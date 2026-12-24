"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartNoAxesCombined, CircleDollarSign, LoaderCircle, Pencil, PiggyBank, Send, TrendingUp, Trash2, X } from "lucide-react";
import type { GroupRrspEntry, GroupRrspReport } from "@financial/contracts";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { DateFilterInput } from "@/components/ui/date-filter-input";
import { SectionCard } from "@/components/ui/section-card";
import { groupRrspGateway } from "@/features/investments/services/http-group-rrsp-gateway";
import { formatCurrency, formatSignedCurrency, moneyTone } from "@/lib/currency";

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function currentYear() {
  return new Date().getFullYear();
}

function compactMoney(value: unknown) {
  return new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", notation: "compact", maximumFractionDigits: 1 }).format(Number(value));
}

function Metric({ label, value, icon, tone = "text-slate-50", note }: { label: string; value: string; icon: "value" | "purchased" | "return"; tone?: string; note: string }) {
  const Icon = icon === "value" ? CircleDollarSign : icon === "purchased" ? PiggyBank : TrendingUp;
  return <div className="panel rounded-2xl p-5"><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500"><Icon size={15} className="text-sky-300" />{label}</p><strong className={`mt-3 block text-2xl ${tone}`}>{value}</strong><p className="mt-2 text-xs text-slate-500">{note}</p></div>;
}

function AccountValueChart({ entries, years }: { entries: GroupRrspEntry[]; years: number[] }) {
  const data = entries.filter((entry) => years.includes(Number(entry.date.slice(0, 4)))).sort((left, right) => left.date.localeCompare(right.date)).map((entry) => ({ date: entry.date, "Account value": entry.accountValue, "Total purchased": entry.totalPurchased, Return: entry.investmentReturn }));
  if (!data.length) return <p className="grid min-h-80 place-items-center text-sm text-slate-400">No Group RRSP entries match the selected years.</p>;
  return <div className="h-96 min-w-0"><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 24, right: 12, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="date" tick={{ fill: "#94a3b8", fontSize: 12 }} minTickGap={32} /><YAxis tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={76} /><Tooltip formatter={(value) => formatCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Legend /><Line type="monotone" dataKey="Account value" stroke="#7dd3fc" strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 6 }} /><Line type="monotone" dataKey="Total purchased" stroke="#a3e635" strokeWidth={2} dot={false} /><Line type="monotone" dataKey="Return" stroke="#c084fc" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></div>;
}

function FundingChart({ entries }: { entries: GroupRrspEntry[] }) {
  const data = [...new Set(entries.map((entry) => entry.date.slice(0, 4)))].sort().map((year) => ({ year, "Total purchased": entries.filter((entry) => entry.date.startsWith(year)).reduce((total, entry) => total + entry.totalPurchased, 0) }));
  if (!data.length) return <p className="grid min-h-80 place-items-center text-sm text-slate-400">Record a total purchased amount to start this chart.</p>;
  return <div className="h-96 min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 42, right: 10, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="year" tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={76} /><Tooltip formatter={(value) => formatCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Bar dataKey="Total purchased" fill="#a3e635" radius={[5, 5, 0, 0]}><LabelList dataKey="Total purchased" position="top" formatter={compactMoney} fill="#f8fafc" fontSize={13} fontWeight={800} /></Bar></BarChart></ResponsiveContainer></div>;
}

export function GroupRrspPage() {
  const [report, setReport] = useState<GroupRrspReport | null>(null);
  const [date, setDate] = useState(today());
  const [totalPurchased, setTotalPurchased] = useState(0);
  const [investmentReturn, setInvestmentReturn] = useState(0);
  const [editing, setEditing] = useState<GroupRrspEntry | null>(null);
  const [selectedYears, setSelectedYears] = useState<number[]>([currentYear()]);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function storeReport(next: GroupRrspReport) {
    setReport(next);
    const years = [...new Set(next.entries.map((entry) => Number(entry.date.slice(0, 4))))];
    const latest = years.length ? Math.max(...years) : currentYear();
    setSelectedYears((current) => { const retained = current.filter((year) => years.includes(year)); return retained.length ? retained : [latest]; });
  }

  useEffect(() => { void groupRrspGateway.getReport().then(storeReport).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load Group RRSP.")); }, []);

  const years = useMemo(() => [...new Set(report?.entries.map((entry) => Number(entry.date.slice(0, 4))) ?? [])].sort((left, right) => right - left), [report]);
  const visibleYears = selectedYears.filter((year) => years.includes(year));
  const analysisYears = visibleYears.length ? visibleYears : years.length ? [years[0]] : [];

  function cancelEdit() {
    setEditing(null);
    setDate(today());
    setTotalPurchased(0);
    setInvestmentReturn(0);
  }

  function edit(entry: GroupRrspEntry) {
    setEditing(entry);
    setDate(entry.date);
    setTotalPurchased(entry.totalPurchased);
    setInvestmentReturn(entry.investmentReturn);
    setMessage("");
    setError("");
  }

  function toggleYear(year: number) {
    setSelectedYears((current) => current.includes(year) ? current.filter((item) => item !== year) : [...current, year].sort((left, right) => right - left));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!date || totalPurchased < 0 || (!totalPurchased && !investmentReturn)) {
      setError("Enter a date and a total purchased amount or an investment return/loss.");
      return;
    }
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const draft = { date, totalPurchased, investmentReturn };
      const next = editing ? await groupRrspGateway.correct(editing.id, draft) : await groupRrspGateway.createUpdate(draft);
      storeReport(next);
      const action = editing ? "Entry corrected" : "Entry recorded";
      cancelEdit();
      setMessage(`${action}. Account value and charts were recalculated.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save Group RRSP entry.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteEntry(entry: GroupRrspEntry) {
    if (!window.confirm(`Delete the Group RRSP entry from ${entry.date}? It will remain in audit history but be removed from totals and charts.`)) return;
    setDeletingId(entry.id);
    setMessage("");
    setError("");
    try {
      await groupRrspGateway.void(entry.id);
      if (editing?.id === entry.id) cancelEdit();
      storeReport(await groupRrspGateway.getReport());
      setMessage("Entry deleted from active totals. The audit record was preserved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete Group RRSP entry.");
    } finally {
      setDeletingId(null);
    }
  }

  const summary = report?.summary;
  return <AppShell title="Group RRSP (Sun Life)" description="Employer retirement plan: total purchases, investment return and account value.">
    <div className="space-y-6">
      <SectionCard eyebrow={editing ? "Correction" : "New entry"} title={editing ? "Edit Group RRSP entry" : "Record Group RRSP entry"}>
        <p className="-mt-3 mb-5 max-w-4xl text-sm leading-6 text-slate-400">This follows the Excel ledger exactly: <strong className="text-slate-200">Total purchased</strong> is the combined value formerly calculated in column G; <strong className="text-slate-200">Investment return / loss</strong> is column H; and <strong className="text-slate-200">Account value</strong> is calculated as G + H, equivalent to column J.</p>
        <form className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" onSubmit={submit}>
          <label><span className="label">Date</span><DateFilterInput value={date} onChange={(event) => setDate(event.target.value)} /></label>
          <label><span className="label">Capital invested / total purchased (CAD)</span><CurrencyInput value={totalPurchased} onValueChange={setTotalPurchased} ariaLabel="Capital invested total purchased in Canadian dollars" /></label>
          <label><span className="label">Investment return or loss (CAD)</span><CurrencyInput value={investmentReturn} onValueChange={setInvestmentReturn} ariaLabel="Investment return or loss in Canadian dollars" /></label>
          <div className="rounded-xl border border-slate-800 bg-slate-950/40 px-4 py-3"><p className="label">Calculated account value</p><strong className={moneyTone(totalPurchased + investmentReturn, "text-lime-200")}>{formatCurrency(totalPurchased + investmentReturn)}</strong></div>
          <div className="flex items-center gap-3 xl:col-span-4"><Button type="submit" disabled={saving}>{saving ? <LoaderCircle size={16} className="animate-spin" /> : <Send size={16} />}{editing ? "Save correction" : "Record entry"}</Button>{editing && <Button type="button" tone="secondary" onClick={cancelEdit}><X size={16} />Cancel</Button>}</div>
        </form>
      </SectionCard>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Metric label="Account value" value={formatCurrency(summary?.accountValue ?? 0)} icon="value" note="Sum of all active Account value entries" />
        <Metric label="Capital invested" value={formatCurrency(summary?.totalPurchased ?? 0)} icon="purchased" note="Sum of Total purchased (Excel column G)" />
        <Metric label="Investment return" value={formatSignedCurrency(summary?.investmentReturn ?? 0)} icon="return" tone={moneyTone(summary?.investmentReturn ?? 0, "text-lime-200")} note="Sum of return/loss (Excel column H)" />
        <Metric label="Investment return %" value={`${((summary?.investmentReturnPercent ?? 0) * 100).toFixed(2)}%`} icon="return" tone={moneyTone(summary?.investmentReturnPercent ?? 0, "text-lime-200")} note="Total return divided by capital invested" />
      </div>

      <SectionCard eyebrow="Account value" title="Account value by entry">
        <AccountValueChart entries={report?.entries ?? []} years={analysisYears} />
        <div className="mt-4 border-t border-slate-800 pt-4"><p className="mb-3 text-xs text-slate-500">Select one or more years to keep the chart readable. It displays the calculated Account value for each ledger entry (Excel column J).</p><div className="flex flex-wrap gap-2">{years.map((year) => <Button key={year} type="button" tone={analysisYears.includes(year) ? "primary" : "secondary"} className="min-h-8 px-3 py-1.5" onClick={() => toggleYear(year)}>{year}</Button>)}</div></div>
      </SectionCard>

      <SectionCard eyebrow="Funding" title="Annual total purchased"><FundingChart entries={report?.entries ?? []} /></SectionCard>

      <SectionCard eyebrow="Editable ledger" title={`${report?.entries.length ?? 0} active Group RRSP entries`}>
        {!report?.entries.length ? <div className="grid min-h-32 place-items-center text-sm text-slate-400"><div className="text-center"><ChartNoAxesCombined className="mx-auto mb-3 text-sky-300" size={24} /><p>No Group RRSP entries yet.</p></div></div> : <div className="overflow-x-auto"><table className="w-full min-w-[48rem] text-left text-sm"><thead className="border-b border-slate-700/70 text-xs uppercase tracking-wide text-slate-500"><tr><th className="pb-3">Date</th><th className="pb-3 text-right">Total purchased</th><th className="pb-3 text-right">Return / loss</th><th className="pb-3 text-right">Account value</th><th className="pb-3 text-right">Action</th></tr></thead><tbody>{report.entries.map((entry) => <tr key={entry.id} className="border-b border-slate-800/90 last:border-0"><td className="whitespace-nowrap py-3 text-slate-300">{entry.date}</td><td className="py-3 text-right font-bold text-slate-100">{formatCurrency(entry.totalPurchased)}</td><td className={`py-3 text-right font-bold ${moneyTone(entry.investmentReturn, "text-lime-200")}`}>{formatSignedCurrency(entry.investmentReturn)}</td><td className={`py-3 text-right font-bold ${moneyTone(entry.accountValue, "text-slate-100")}`}>{formatCurrency(entry.accountValue)}</td><td className="py-2 text-right"><div className="flex justify-end gap-2"><Button type="button" tone="secondary" className="min-h-8 px-2 py-1" disabled={deletingId === entry.id} onClick={() => edit(entry)}><Pencil size={14} />Edit</Button><Button type="button" tone="danger" className="min-h-8 px-2 py-1" disabled={deletingId === entry.id} onClick={() => void deleteEntry(entry)}><Trash2 size={14} />{deletingId === entry.id ? "Deleting..." : "Delete"}</Button></div></td></tr>)}</tbody></table></div>}
      </SectionCard>
      {message && <p className="text-sm text-lime-200">{message}</p>}{error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    </div>
  </AppShell>;
}
