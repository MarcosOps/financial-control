"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Filter, LoaderCircle, Pencil, ReceiptText, Save, Trash2, X } from "lucide-react";
import type {
  ExpenseDraft,
  FormsCatalog,
  IncomeDraft,
  LedgerEntry,
  LedgerFilters,
  LedgerPageData,
  PaymentSource,
} from "@financial/contracts";
import { AppShell } from "@/components/layout/app-shell";
import { DateFilterInput } from "@/components/ui/date-filter-input";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { OptionalCurrencyInput } from "@/components/ui/optional-currency-input";
import { SectionCard } from "@/components/ui/section-card";
import { SearchableListInput } from "@/components/ui/searchable-list-input";
import { formatCurrency, formatSignedCurrency, moneyTone } from "@/lib/currency";
import { formsCatalogGateway } from "@/features/catalog/services/http-forms-catalog-gateway";
import { ledgerGateway } from "@/features/ledger/services/http-ledger-gateway";

type LedgerKind = "expense" | "income";

function sourceLabel(source?: string) {
  if (source === "WS_VISA") return "WS VISA";
  return source ?? "—";
}

function LedgerRows({
  entries,
  kind,
  onEdit,
  onVoid,
  changingId,
}: {
  entries: LedgerEntry[];
  kind: LedgerKind;
  onEdit: (entry: LedgerEntry) => void;
  onVoid: (entry: LedgerEntry) => void;
  changingId: string | null;
}) {
  if (!entries.length) {
    return <div className="grid min-h-44 place-items-center text-center text-sm text-slate-400">No {kind === "expense" ? "expenses" : "income entries"} match these filters.</div>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[48rem] text-left text-sm">
        <thead className="border-b border-slate-700/70 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="pb-3 font-bold">Date</th>
            {kind === "expense" && <th className="pb-3 font-bold">Category</th>}
            <th className="pb-3 font-bold">{kind === "expense" ? "Subcategory" : "Category"}</th>
            {kind === "expense" && <th className="pb-3 font-bold">Source</th>}
            {kind === "expense" && <th className="pb-3 text-center font-bold">PG</th>}
            <th className="pb-3 text-right font-bold">Amount</th>
            <th className="pb-3 text-right font-bold">Actions</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => {
            const changing = changingId === entry.id;
            const signedAmount = kind === "expense" ? -entry.amount : entry.amount;
            return (
              <tr key={entry.id} className="border-b border-slate-800/90 last:border-0">
                <td className="whitespace-nowrap py-3 text-slate-400">{entry.date}</td>
                {kind === "expense" && <td className="py-3 text-slate-400">{entry.category}</td>}
                <td className="py-3 font-semibold text-slate-200">{entry.subcategory ?? entry.category}</td>
                {kind === "expense" && <td className="py-3 text-slate-400">{sourceLabel(entry.source)}</td>}
                {kind === "expense" && <td className="py-3 text-center">{entry.source !== "CASH" && entry.reconciled ? <span className="inline-flex rounded-full border border-lime-300/30 bg-lime-300/10 px-2 py-0.5 text-xs font-black text-lime-200">PG</span> : ""}</td>}
                <td className={`whitespace-nowrap py-3 text-right font-bold ${moneyTone(signedAmount, kind === "expense" ? "text-rose-200" : "text-lime-200")}`}>
                  {formatSignedCurrency(signedAmount)}
                </td>
                <td className="whitespace-nowrap py-2 text-right">
                  <div className="inline-flex gap-2">
                    <Button type="button" tone="secondary" className="min-h-8 px-2 py-1" disabled={changing} onClick={() => onEdit(entry)}>
                      <Pencil size={14} /> Edit
                    </Button>
                    <Button type="button" tone="danger" className="min-h-8 px-2 py-1" disabled={changing} onClick={() => onVoid(entry)}>
                      <Trash2 size={14} /> Delete
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function CorrectionEditor({
  entry,
  kind,
  catalog,
  saving,
  onCancel,
  onSave,
}: {
  entry: LedgerEntry;
  kind: LedgerKind;
  catalog: FormsCatalog;
  saving: boolean;
  onCancel: () => void;
  onSave: (draft: ExpenseDraft | IncomeDraft) => Promise<void>;
}) {
  const [date, setDate] = useState(entry.date);
  const [amount, setAmount] = useState(entry.amount);
  const [source, setSource] = useState<PaymentSource>(entry.source ?? "CASH");
  const [subcategory, setSubcategory] = useState(entry.subcategory ?? "");
  const [category, setCategory] = useState(entry.category);
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!date || !Number.isFinite(amount) || amount === 0 || (kind === "expense" ? !subcategory : !category)) {
      setMessage("Complete all fields and enter a non-zero amount.");
      return;
    }
    await onSave(kind === "expense"
      ? { date, amount, source, subcategory }
      : { date, amount, category });
  }

  return (
    <SectionCard eyebrow="Audit-safe correction" title={`Correct ${kind === "expense" ? "expense" : "income"}`}>
      <p className="-mt-3 mb-4 text-sm leading-6 text-amber-100/80">
        Saving creates a corrected entry and cancels the original. The original is retained for audit but no longer counts in totals.
      </p>
      <form onSubmit={submit} className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <label>
          <span className="label">Date</span>
          <DateFilterInput value={date} onChange={(event) => setDate(event.target.value)} required />
        </label>
        {kind === "expense" ? (
          <>
            <label>
              <span className="label">Subcategory</span>
              <SearchableListInput options={catalog.expenseCategories} value={subcategory} onValueChange={setSubcategory} ariaLabel="Corrected expense subcategory" placeholder="Type to search subcategories" required />
            </label>
            <label>
              <span className="label">Payment source</span>
              <SearchableListInput options={catalog.paymentMethods} value={source} onValueChange={(value) => setSource(value as PaymentSource)} ariaLabel="Corrected payment source" placeholder="Choose payment source" required />
            </label>
          </>
        ) : (
          <label>
            <span className="label">Category</span>
            <SearchableListInput options={catalog.incomeCategories} value={category} onValueChange={setCategory} ariaLabel="Corrected income category" placeholder="Type to search categories" required />
          </label>
        )}
        <label>
          <span className="label">Amount (CAD)</span>
          <CurrencyInput value={amount} onValueChange={setAmount} ariaLabel="Corrected amount in Canadian dollars" />
        </label>
        <div className="flex flex-wrap items-end gap-3 xl:col-span-4">
          <Button type="submit" disabled={saving}><Save size={16} /> {saving ? "Saving..." : "Save correction"}</Button>
          <Button type="button" tone="secondary" disabled={saving} onClick={onCancel}><X size={16} /> Cancel</Button>
        </div>
      </form>
      {message && <p role="alert" className="mt-3 text-sm text-rose-300">{message}</p>}
    </SectionCard>
  );
}

export function LedgerPage({ kind }: { kind: LedgerKind }) {
  const [catalog, setCatalog] = useState<FormsCatalog | null>(null);
  const [data, setData] = useState<LedgerPageData | null>(null);
  const [filters, setFilters] = useState<LedgerFilters>({});
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<LedgerEntry | null>(null);
  const [changingId, setChangingId] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const loading = data === null && !error;

  const categoryOptions = kind === "expense" ? (catalog?.expenseParentCategories ?? []) : (catalog?.incomeCategories ?? []);
  const subcategoryOptions = useMemo(
    () => (catalog?.expenseCategories ?? []).filter((item) => !filters.category || item.categoryValue === filters.category),
    [catalog, filters.category],
  );

  useEffect(() => {
    void formsCatalogGateway.getFormsCatalog().then(setCatalog).catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : "Catalog service is unavailable.");
    });
  }, []);

  useEffect(() => {
    const request = kind === "expense" ? ledgerGateway.getExpenses(filters) : ledgerGateway.getIncome(filters);
    void request.then((result) => {
      setData(result);
      setError("");
    }).catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : "Could not load ledger.");
    });
  }, [filters, kind, revision]);

  function update(name: keyof LedgerFilters, value: string) {
    setFilters((current) => {
      const next = { ...current, [name]: value || undefined };
      if (name === "category" && kind === "expense") next.subcategory = undefined;
      return next;
    });
  }

  function updateAmount(name: "minAmount" | "maxAmount", value?: number) {
    setFilters((current) => ({ ...current, [name]: value }));
  }

  async function voidEntry(entry: LedgerEntry) {
    if (!window.confirm(`Cancel ${kind} of ${formatCurrency(entry.amount)} from ${entry.date}? It will remain in the audit history.`)) return;
    setChangingId(entry.id);
    try {
      await ledgerGateway.voidEntry(entry.id);
      setEditing(null);
      setRevision((value) => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not cancel entry.");
    } finally {
      setChangingId(null);
    }
  }

  async function saveCorrection(draft: ExpenseDraft | IncomeDraft) {
    if (!editing) return;
    setChangingId(editing.id);
    try {
      if (kind === "expense") {
        await ledgerGateway.correctExpense(editing.id, draft as ExpenseDraft);
      } else {
        await ledgerGateway.correctIncome(editing.id, draft as IncomeDraft);
      }
      setEditing(null);
      setRevision((value) => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save correction.");
    } finally {
      setChangingId(null);
    }
  }

  const title = kind === "expense" ? "Expenses" : "Income";
  const signedTotal = kind === "expense" ? -(data?.total ?? 0) : data?.total ?? 0;
  const totalTone = moneyTone(signedTotal, kind === "expense" ? "text-rose-200" : "text-lime-200");

  return (
    <AppShell title={title} description={`Persistent ${kind} ledger. Filter, correct or cancel entries created from Forms.`}>
      <div className="space-y-6">
        <SectionCard eyebrow="Ledger filters" title={`Review ${title.toLowerCase()}`}>
          <div className="grid items-end gap-3 md:grid-cols-2 xl:grid-cols-4 2xl:grid-cols-8">
            <label><span className="label">From</span><DateFilterInput value={filters.from ?? ""} onChange={(event) => update("from", event.target.value)} /></label>
            <label><span className="label">To</span><DateFilterInput value={filters.to ?? ""} onChange={(event) => update("to", event.target.value)} /></label>
            <label><span className="label">Category</span><SearchableListInput options={categoryOptions} value={filters.category ?? ""} onValueChange={(value) => update("category", value)} ariaLabel="Filter category" placeholder="All categories" /></label>
            {kind === "expense" && <label><span className="label">Subcategory</span><SearchableListInput options={subcategoryOptions} value={filters.subcategory ?? ""} onValueChange={(value) => update("subcategory", value)} ariaLabel="Filter subcategory" placeholder="All subcategories" /></label>}
            {kind === "expense" && <label><span className="label">Payment source</span><SearchableListInput options={[{ value: "", label: "All sources" }, ...(catalog?.paymentMethods ?? [])]} value={filters.source ?? ""} onValueChange={(value) => update("source", value)} ariaLabel="Filter payment source" placeholder="All sources" /></label>}
            {kind === "expense" && <label><span className="label">Payment status</span><SearchableListInput options={[{ value: "", label: "All entries" }, { value: "pg", label: "PG" }, { value: "not_pg", label: "Not PG" }]} value={filters.paid ?? ""} onValueChange={(value) => update("paid", value)} ariaLabel="Filter payment status" placeholder="All entries" /></label>}
            <label><span className="label">Amount min. (CAD)</span><OptionalCurrencyInput value={filters.minAmount} onValueChange={(value) => updateAmount("minAmount", value)} ariaLabel="Minimum amount" /></label>
            <label><span className="label">Amount max. (CAD)</span><OptionalCurrencyInput value={filters.maxAmount} onValueChange={(value) => updateAmount("maxAmount", value)} ariaLabel="Maximum amount" /></label>
          </div>
          <div className="mt-4 flex justify-end"><Button type="button" tone="secondary" onClick={() => setFilters({})}><Filter size={16} /> Clear filters</Button></div>
        </SectionCard>

        {editing && catalog && <CorrectionEditor entry={editing} kind={kind} catalog={catalog} saving={changingId === editing.id} onCancel={() => setEditing(null)} onSave={saveCorrection} />}

        <SectionCard eyebrow="Audited ledger" title={`${data?.count ?? 0} active entries`}>
          <div className="mb-5 flex items-center justify-between rounded-xl border border-slate-700/70 bg-slate-950/40 p-4"><span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-300"><ReceiptText size={17} className="text-sky-300" /> Filtered total</span><strong className={`text-lg ${totalTone}`}>{formatSignedCurrency(signedTotal)}</strong></div>
          {loading ? <div className="grid min-h-44 place-items-center text-slate-400"><LoaderCircle size={20} className="animate-spin" /></div> : <LedgerRows entries={data?.entries ?? []} kind={kind} onEdit={setEditing} onVoid={voidEntry} changingId={changingId} />}
          {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
        </SectionCard>
        <p className="rounded-xl border border-amber-300/20 bg-amber-300/5 p-4 text-sm leading-6 text-amber-100/80"><strong>Audit rule:</strong> Delete cancels an entry without erasing it. Edit creates a corrected replacement and cancels the original, so totals and calculated balances use only active entries.</p>
      </div>
    </AppShell>
  );
}
