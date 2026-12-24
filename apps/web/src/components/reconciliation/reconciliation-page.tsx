"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, FileUp, Link2, LoaderCircle, RefreshCw } from "lucide-react";
import type { FormsCatalog, ReconciliationBatch } from "@financial/contracts";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { SearchableListInput } from "@/components/ui/searchable-list-input";
import { SectionCard } from "@/components/ui/section-card";
import { formsCatalogGateway } from "@/features/catalog/services/http-forms-catalog-gateway";
import { reconciliationGateway } from "@/features/reconciliation/services/http-reconciliation-gateway";
import { formatCurrency } from "@/lib/currency";

type Selection = Record<string, string>;

function daysApart(line: ReconciliationBatch["lines"][number], candidate: ReconciliationBatch["lines"][number]["candidates"][number]) {
  const lineDate = line.postDate ?? line.transactionDate;
  if (!lineDate) return Number.POSITIVE_INFINITY;
  return Math.abs(new Date(`${lineDate}T00:00:00Z`).getTime() - new Date(`${candidate.date}T00:00:00Z`).getTime()) / 86_400_000;
}

/** Selects exact-value candidates one-to-one, favouring the closest CSV date. */
function suggestedSelection(lines: ReconciliationBatch["lines"], current: Selection = {}) {
  const selected: Selection = {};
  const used = new Set<string>();
  for (const line of lines) {
    const preserved = current[line.id];
    if (!line.matchedEntry && preserved && line.candidates.some((candidate) => candidate.id === preserved) && !used.has(preserved)) {
      selected[line.id] = preserved;
      used.add(preserved);
    }
  }
  const unresolved = lines.filter((line) => !line.matchedEntry && !selected[line.id]).map((line) => ({
    line,
    candidates: line.candidates.filter((candidate) => daysApart(line, candidate) <= 35),
  })).filter((item) => item.candidates.length).sort((left, right) => {
    const byCandidateCount = left.candidates.length - right.candidates.length;
    if (byCandidateCount) return byCandidateCount;
    return daysApart(left.line, left.candidates[0]) - daysApart(right.line, right.candidates[0]);
  });
  for (const item of unresolved) {
    const selectedCandidate = [...item.candidates].sort((left, right) => daysApart(item.line, left) - daysApart(item.line, right)).find((candidate) => !used.has(candidate.id));
    if (selectedCandidate) {
      selected[item.line.id] = selectedCandidate.id;
      used.add(selectedCandidate.id);
    }
  }
  return selected;
}

export function ReconciliationPage() {
  const [catalog, setCatalog] = useState<FormsCatalog | null>(null);
  const [source, setSource] = useState("WS_VISA");
  const [batch, setBatch] = useState<ReconciliationBatch | null>(null);
  const [selected, setSelected] = useState<Selection>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    void formsCatalogGateway.getFormsCatalog()
      .then(setCatalog)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load payment sources."));
  }, []);

  useEffect(() => {
    void reconciliationGateway.latest(source)
      .then((loaded) => {
        setBatch(loaded);
        setSelected(loaded ? suggestedSelection(loaded.lines) : {});
        setError("");
        setMessage(loaded ? `Latest ${source} import restored. Review selections before applying.` : "");
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load reconciliation import."));
  }, [source]);

  const selectedRows = useMemo(() => batch?.lines.filter((line) => selected[line.id]) ?? [], [batch, selected]);
  const selectedTotal = useMemo(() => selectedRows.reduce((total, line) => total + line.amount, 0), [selectedRows]);
  const matchCount = useMemo(() => batch?.lines.filter((line) => !line.matchedEntry && line.candidates.length > 0).length ?? 0, [batch]);
  const cardSources = catalog?.paymentMethods.filter((method) => method.kind === "card") ?? [];

  async function importFile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get("file");
    if (!(file instanceof File) || !file.name) {
      setError("Choose the card CSV file first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const imported = await reconciliationGateway.importCsv(source, file);
      setBatch(imported);
      setSelected(suggestedSelection(imported.lines));
      setMessage(`${imported.lines.length} CSV rows imported. Suggested matches are selected but not applied.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not import CSV.");
    } finally {
      setBusy(false);
    }
  }

  async function applySelected() {
    if (!batch || !selectedRows.length) return;
    setBusy(true);
    setError("");
    try {
      const updated = await reconciliationGateway.applyMatches(
        batch.id,
        selectedRows.map((line) => ({ lineId: line.id, transactionId: selected[line.id] })),
      );
      setBatch(updated);
      setSelected(suggestedSelection(updated.lines));
      setMessage(`${selectedRows.length} selected matches were recorded as PG. Wealthsimple and the card calculated balances were settled together.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not apply reconciliation.");
    } finally {
      setBusy(false);
    }
  }

  async function refreshSuggestions() {
    if (!batch) return;
    setBusy(true);
    setError("");
    try {
      const refreshed = await reconciliationGateway.refresh(batch.id);
      setBatch(refreshed);
      setSelected((current) => suggestedSelection(refreshed.lines, current));
      setMessage("Suggestions refreshed from current active Ledger expenses. No matches were applied.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not refresh suggestions.");
    } finally {
      setBusy(false);
    }
  }

  async function closeImport() {
    if (!batch || !window.confirm("Clear this imported CSV from the active reconciliation screen? Confirmed matches remain in the audit history.")) return;
    setBusy(true);
    setError("");
    try {
      await reconciliationGateway.closeImport(batch.id);
      setBatch(null);
      setSelected({});
      setMessage("Imported CSV cleared. Confirmed matches remain in the audit history.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not close reconciliation import.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell title="Reconciliation" description="Import a card CSV, review exact-value matches, then confirm only the links you trust.">
      <div className="space-y-6">
        <SectionCard eyebrow="Reconciliation" title="1. Import CSV">
          <form className="grid gap-4 lg:grid-cols-[0.8fr_1.4fr_auto]" onSubmit={importFile}>
            <label><span className="label">Card source</span><SearchableListInput options={cardSources.length ? cardSources : [{ value: "WS_VISA", label: "WS VISA" }]} value={source} onValueChange={setSource} ariaLabel="Reconciliation card source" placeholder="Choose card source" required /></label>
            <label><span className="label">Card CSV</span><input className="field cursor-pointer" type="file" name="file" accept=".csv,text/csv" /></label>
            <div className="flex items-end"><Button type="submit" disabled={busy}><FileUp size={16} /> Import CSV</Button></div>
          </form>
          <p className="mt-4 text-xs text-slate-500">Expected columns: <code>transaction_date</code>, <code>post_date</code>, <code>type</code>, <code>details</code>, <code>amount</code> and <code>currency</code>. Only <code>amount</code> is required.</p>
        </SectionCard>

        {batch && <>
          <div className="grid gap-4 md:grid-cols-3">
            <Metric label="Imported rows" value={String(batch.lines.length)} />
            <Metric label="Matches" value={String(matchCount)} tone="text-lime-200" />
            <Metric label="Selected" value={`${selectedRows.length} · ${formatCurrency(selectedTotal)}`} tone="text-sky-200" />
          </div>
          <SectionCard eyebrow={`Import: ${batch.filename}`} title="2. Review each suggested match">
            <div className="mb-5 flex flex-wrap gap-2">
              <Button type="button" tone="secondary" disabled={busy} onClick={() => void refreshSuggestions()}><RefreshCw size={16} /> Refresh matches</Button>
              <Button type="button" tone="secondary" disabled={busy || !matchCount} onClick={() => setSelected(suggestedSelection(batch.lines))}>Select all matches</Button>
              <Button type="button" tone="secondary" disabled={busy || !selectedRows.length} onClick={() => setSelected({})}>Unselect all matches</Button>
              <Button type="button" disabled={busy || !selectedRows.length} onClick={() => void applySelected()}><Link2 size={16} /> Apply {selectedRows.length} selected</Button>
              <Button type="button" tone="danger" disabled={busy} onClick={() => void closeImport()}>Clear imported CSV</Button>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-[920px] w-full text-left text-sm">
                <thead className="border-b border-slate-700 text-xs uppercase tracking-wide text-slate-500"><tr><th className="pb-3 pr-3">CSV</th><th className="pb-3 pr-3">Date / details</th><th className="pb-3 pr-3 text-right">Amount</th><th className="pb-3 pr-3">Ledger match</th><th className="pb-3">Status</th></tr></thead>
                <tbody className="divide-y divide-slate-800">
                  {batch.lines.map((line) => {
                    const chosen = selected[line.id] ?? "";
                    return <tr key={line.id} className="align-top"><td className="py-4 pr-3 text-slate-500">#{line.lineNumber}</td><td className="py-4 pr-3"><div className="font-semibold text-slate-200">{line.details || "No details"}</div><div className="mt-1 text-xs text-slate-500">{line.transactionDate ?? line.postDate ?? "No date"}{line.type ? ` · ${line.type}` : ""}</div></td><td className="py-4 pr-3 text-right font-bold text-rose-200">{formatCurrency(line.amount)}</td><td className="py-4 pr-3">{line.matchedEntry ? <MatchLabel entry={line.matchedEntry} /> : line.candidates.length ? <select className="field min-w-72" value={chosen} onChange={(event) => setSelected((current) => { const next = { ...current, [line.id]: event.target.value }; for (const [otherLineId, candidateId] of Object.entries(next)) if (otherLineId !== line.id && candidateId === event.target.value) delete next[otherLineId]; return next; })}><option value="">Do not reconcile</option>{line.candidates.map((entry) => <option key={entry.id} value={entry.id}>{entry.date} · {entry.category} / {entry.subcategory} · {formatCurrency(entry.amount)}</option>)}</select> : line.otherSourceMatches.length ? <span className="block max-w-64 text-amber-200">Same amount exists in {line.otherSourceMatches.join(", ")}. Check the Ledger source.</span> : <span className="text-slate-500">No active exact-value match</span>}</td><td className="py-4">{line.matchedEntry ? <span className="inline-flex items-center gap-1 font-bold text-lime-300"><CheckCircle2 size={16} /> Reconciled</span> : chosen ? <span className="font-bold text-sky-200">Selected</span> : <span className="text-slate-500">Not selected</span>}</td></tr>;
                  })}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </>}
        {busy && <p className="inline-flex items-center gap-2 text-sm text-sky-200"><LoaderCircle size={16} className="animate-spin" /> Processing safely...</p>}
        {message && <p className="text-sm text-lime-200">{message}</p>}
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      </div>
    </AppShell>
  );
}

function Metric({ label, value, tone = "text-slate-50" }: { label: string; value: string; tone?: string }) {
  return <div className="panel rounded-2xl p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p><p className={`mt-2 text-lg font-black ${tone}`}>{value}</p></div>;
}

function MatchLabel({ entry }: { entry: { date: string; category: string; subcategory: string; amount: number } }) {
  return <div className="rounded-xl border border-lime-300/20 bg-lime-300/5 p-3"><div className="font-bold text-lime-200">{entry.category} / {entry.subcategory}</div><div className="mt-1 text-xs text-slate-400">{entry.date} · {formatCurrency(entry.amount)}</div></div>;
}
