"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BadgeDollarSign, CalendarDays, Landmark, LoaderCircle, Pencil, Send, Trash2, X } from "lucide-react";
import type { DividendAccountCode, DividendAccountOption, DividendEntry, DividendReport } from "@financial/contracts";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { DateFilterInput } from "@/components/ui/date-filter-input";
import { OptionalCurrencyInput } from "@/components/ui/optional-currency-input";
import { SearchableListInput } from "@/components/ui/searchable-list-input";
import { SectionCard } from "@/components/ui/section-card";
import { formatCurrency, moneyTone } from "@/lib/currency";
import { dividendsGateway } from "@/features/investments/services/http-dividends-gateway";

const colors = ["#7dd3fc", "#a3e635", "#c084fc", "#fbbf24", "#fb7185", "#2dd4bf", "#fb923c", "#818cf8", "#f472b6", "#4ade80", "#facc15", "#60a5fa"];

type AccountTotals = Record<DividendAccountCode, number>;
type AccountSymbolTotals = Record<DividendAccountCode, Record<string, number>>;
type AccountChartDatum = { label: string; Total: number; byAccount: AccountTotals };
type MonthlyChartDatum = { month: string; Total: number; monthTotal: number; byAccount: AccountTotals; byAccountSymbol: AccountSymbolTotals } & Record<string, string | number | AccountTotals | AccountSymbolTotals>;

function todayAsIsoDate() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

function currentYear() {
  return new Date().getFullYear();
}

function formatChartTotal(value: unknown) {
  return new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", notation: "compact", maximumFractionDigits: 1 }).format(Number(value));
}

function monthLabel(month: number) {
  return new Intl.DateTimeFormat("en-CA", { month: "short" }).format(new Date(2000, month - 1, 1));
}

function emptyAccountTotals(): AccountTotals {
  return { TFSA: 0, RRSP_WEALTHSIMPLE: 0, NON_REGISTERED: 0 };
}

function accountTotals(entries: DividendEntry[]): AccountTotals {
  return entries.reduce((totals, entry) => ({ ...totals, [entry.account]: totals[entry.account] + entry.amount }), emptyAccountTotals());
}

function accountSymbolTotals(entries: DividendEntry[]): AccountSymbolTotals {
  const totals: AccountSymbolTotals = { TFSA: {}, RRSP_WEALTHSIMPLE: {}, NON_REGISTERED: {} };
  entries.forEach((entry) => { totals[entry.account][entry.symbol] = (totals[entry.account][entry.symbol] ?? 0) + entry.amount; });
  return totals;
}

function Metric({ label, value, icon, tone = "text-slate-50" }: { label: string; value: string; icon: "total" | "year" | "symbols"; tone?: string }) {
  const Icon = icon === "total" ? BadgeDollarSign : icon === "year" ? CalendarDays : Landmark;
  return <div className="panel rounded-2xl p-5"><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500"><Icon size={15} className="text-sky-300" /> {label}</p><strong className={`mt-3 block text-2xl ${tone}`}>{value}</strong></div>;
}

function AccountBreakdownTooltip({ active, payload, accounts }: { active?: boolean; payload?: Array<{ payload?: AccountChartDatum }>; accounts: DividendAccountOption[] }) {
  const datum = payload?.[0]?.payload;
  if (!active || !datum) return null;
  return <div className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm shadow-xl"><p className="font-black text-slate-100">{datum.label}</p><p className="mt-1 font-bold text-lime-200">Total: {formatCurrency(datum.Total)}</p><div className="mt-3 space-y-1.5 border-t border-slate-700 pt-2 text-slate-300">{accounts.filter((account) => datum.byAccount[account.value] !== 0).map((account) => { const value = datum.byAccount[account.value]; const percent = datum.Total === 0 ? 0 : (value / datum.Total) * 100; return <p key={account.value} className="flex gap-4"><span className="flex-1">{account.label}</span><span>{formatCurrency(value)}</span><span className="w-14 text-right text-slate-400">{percent.toFixed(1)}%</span></p>; })}</div></div>;
}

function MonthlyAccountTooltip({ active, payload, accounts }: { active?: boolean; payload?: Array<{ payload?: MonthlyChartDatum }>; accounts: DividendAccountOption[] }) {
  const datum = payload?.[0]?.payload;
  if (!active || !datum) return null;
  const shownPercent = datum.monthTotal === 0 ? 0 : (datum.Total / datum.monthTotal) * 100;
  return <div className="max-h-[32rem] min-w-[25rem] overflow-y-auto rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm shadow-xl">
    <p className="font-black text-slate-100">{datum.month}</p>
    <p className="mt-1 font-bold text-lime-200">Total month: {formatCurrency(datum.monthTotal)}</p>
    <div className="mt-3 space-y-3 border-t border-slate-700 pt-2 text-slate-300">
      {accounts.filter((account) => datum.byAccount[account.value] !== 0).map((account) => {
        const value = datum.byAccount[account.value];
        const percent = datum.monthTotal === 0 ? 0 : (value / datum.monthTotal) * 100;
        const symbols = Object.entries(datum.byAccountSymbol[account.value]).sort(([, left], [, right]) => right - left);
        return <div key={account.value}>
          <p className="flex gap-4 font-bold text-slate-100"><span className="flex-1">{account.label}</span><span className="whitespace-nowrap">{formatCurrency(value)}</span><span className="w-14 whitespace-nowrap text-right text-slate-400">{percent.toFixed(1)}%</span></p>
          <div className="mt-1.5 space-y-1 border-l border-slate-700 pl-3 text-xs">{symbols.map(([symbol, symbolValue]) => {
            const accountPercent = value === 0 ? 0 : (symbolValue / value) * 100;
            const monthPercent = datum.monthTotal === 0 ? 0 : (symbolValue / datum.monthTotal) * 100;
            return <p key={symbol} className="flex gap-3"><span className="min-w-0 flex-1 text-sky-200">{symbol}</span><span className="whitespace-nowrap">{formatCurrency(symbolValue)}</span><span className="w-36 whitespace-nowrap text-right text-slate-400">{accountPercent.toFixed(1)}% acct · {monthPercent.toFixed(1)}%</span></p>;
          })}</div>
        </div>;
      })}
    </div>
    {datum.Total !== datum.monthTotal && <p className="mt-3 border-t border-slate-700 pt-2 text-xs text-slate-400">Symbols shown: {formatCurrency(datum.Total)} · {shownPercent.toFixed(1)}% of month</p>}
  </div>;
}

function AnnualChart({ entries, accounts }: { entries: DividendEntry[]; accounts: DividendAccountOption[] }) {
  const groups = new Map<number, DividendEntry[]>();
  entries.forEach((entry) => { const year = Number(entry.date.slice(0, 4)); groups.set(year, [...(groups.get(year) ?? []), entry]); });
  const data: AccountChartDatum[] = [...groups.entries()].sort(([left], [right]) => left - right).map(([year, yearEntries]) => ({ label: String(year), Total: yearEntries.reduce((total, entry) => total + entry.amount, 0), byAccount: accountTotals(yearEntries) }));
  return <div className="h-96 min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 42, right: 8, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={74} /><Tooltip content={<AccountBreakdownTooltip accounts={accounts} />} /><Bar dataKey="Total" fill="#a3e635" radius={[5, 5, 0, 0]}><LabelList dataKey="Total" position="top" formatter={formatChartTotal} fill="#f8fafc" fontSize={13} fontWeight={800} /></Bar></BarChart></ResponsiveContainer></div>;
}

function SymbolTotalsChart({ entries, accounts }: { entries: DividendEntry[]; accounts: DividendAccountOption[] }) {
  const groups = new Map<string, DividendEntry[]>();
  entries.forEach((entry) => groups.set(entry.symbol, [...(groups.get(entry.symbol) ?? []), entry]));
  const data: AccountChartDatum[] = [...groups.entries()].map(([symbol, symbolEntries]) => ({ label: symbol, Total: symbolEntries.reduce((total, entry) => total + entry.amount, 0), byAccount: accountTotals(symbolEntries) })).sort((left, right) => right.Total - left.Total);
  if (!data.length) return <p className="grid min-h-72 place-items-center text-sm text-slate-400">No dividends match this account filter.</p>;
  return <div className="min-w-0" style={{ height: Math.max(360, data.length * 36) }}><ResponsiveContainer width="100%" height="100%"><BarChart data={data} layout="vertical" margin={{ top: 8, right: 84, bottom: 8, left: 16 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" horizontal={false} /><XAxis type="number" tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis type="category" dataKey="label" width={72} tick={{ fill: "#cbd5e1", fontSize: 12 }} /><Tooltip content={<AccountBreakdownTooltip accounts={accounts} />} /><Bar dataKey="Total" fill="#38bdf8" radius={[0, 5, 5, 0]}><LabelList dataKey="Total" position="right" formatter={formatChartTotal} fill="#f8fafc" fontSize={12} fontWeight={800} /></Bar></BarChart></ResponsiveContainer></div>;
}

function YearSymbolChart({ entries, years }: { entries: DividendEntry[]; years: number[] }) {
  const symbols = [...new Set(entries.filter((entry) => years.includes(Number(entry.date.slice(0, 4)))).map((entry) => entry.symbol))].sort();
  const data = symbols.map((symbol) => ({ symbol, ...Object.fromEntries(years.map((year) => [String(year), entries.filter((entry) => entry.symbol === symbol && Number(entry.date.slice(0, 4)) === year).reduce((total, entry) => total + entry.amount, 0)])) }));
  if (!data.length) return <p className="grid min-h-72 place-items-center text-sm text-slate-400">No dividends match the selected years and account filter.</p>;
  return <div className="h-96 min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 42, right: 8, bottom: 20, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="symbol" tick={{ fill: "#94a3b8", fontSize: 12 }} interval={0} angle={-25} textAnchor="end" height={72} /><YAxis tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={74} /><Tooltip formatter={(value) => formatCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Legend />{years.map((year, index) => <Bar key={year} dataKey={String(year)} fill={colors[index % colors.length]} radius={[5, 5, 0, 0]}><LabelList dataKey={String(year)} position="top" formatter={formatChartTotal} fill="#f8fafc" fontSize={12} fontWeight={800} /></Bar>)}</BarChart></ResponsiveContainer></div>;
}

function MonthlyChart({ entries, year, accounts }: { entries: DividendEntry[]; year: number; accounts: DividendAccountOption[] }) {
  const yearEntries = entries.filter((entry) => Number(entry.date.slice(0, 4)) === year);
  const symbols = [...new Set(yearEntries.map((entry) => entry.symbol))].sort();
  const [selectedSymbols, setSelectedSymbols] = useState<string[]>([]);
  const activeSelection = selectedSymbols.filter((symbol) => symbols.includes(symbol));
  const visibleSymbols = activeSelection.length ? activeSelection : symbols;
  const data: MonthlyChartDatum[] = Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;
    const monthEntries = yearEntries.filter((entry) => Number(entry.date.slice(5, 7)) === month);
    const bySymbol = Object.fromEntries(visibleSymbols.map((symbol) => [symbol, monthEntries.filter((entry) => entry.symbol === symbol).reduce((total, entry) => total + entry.amount, 0)]));
    return { month: monthLabel(month), Total: Object.values(bySymbol).reduce((total, value) => total + value, 0), monthTotal: monthEntries.reduce((total, entry) => total + entry.amount, 0), byAccount: accountTotals(monthEntries), byAccountSymbol: accountSymbolTotals(monthEntries), ...bySymbol };
  });
  const toggleSymbol = (symbol: string) => setSelectedSymbols((current) => current.includes(symbol) ? current.filter((item) => item !== symbol) : [...current, symbol]);
  if (!symbols.length) return <p className="grid min-h-72 place-items-center text-sm text-slate-400">No dividends were received in {year} for this account filter.</p>;
  return <div className="min-w-0">
    <div className="h-[30rem]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 42, right: 8, bottom: 8, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
          <XAxis dataKey="month" tick={{ fill: "#94a3b8", fontSize: 12 }} />
          <YAxis tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={74} />
          <Tooltip content={<MonthlyAccountTooltip accounts={accounts} />} />
          {visibleSymbols.map((symbol) => <Bar key={symbol} dataKey={symbol} stackId="dividends" fill={colors[symbols.indexOf(symbol) % colors.length]} />)}
          <Line type="monotone" dataKey="Total" stroke="#f8fafc" strokeWidth={3} dot={{ r: 3 }}><LabelList dataKey="Total" position="top" formatter={formatChartTotal} fill="#f8fafc" fontSize={13} fontWeight={800} /></Line>
        </BarChart>
      </ResponsiveContainer>
    </div>
    <div className="mt-4 border-t border-slate-800 pt-4"><p className="mb-3 text-xs text-slate-500">Click a symbol to isolate it. Click more symbols to compare them; clearing the last selection restores all symbols.</p><div className="flex flex-wrap gap-x-4 gap-y-2">{symbols.map((symbol, index) => { const isVisible = !activeSelection.length || activeSelection.includes(symbol); return <button key={symbol} type="button" aria-pressed={isVisible} onClick={() => toggleSymbol(symbol)} className={`inline-flex items-center gap-2 text-xs font-bold transition ${isVisible ? "text-slate-200" : "text-slate-600 line-through"}`}><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colors[index % colors.length] }} />{symbol}</button>; })}</div></div>
  </div>;
}

export function DividendsPage() {
  const [report, setReport] = useState<DividendReport | null>(null);
  const [account, setAccount] = useState<DividendAccountCode | "ALL">("ALL");
  const [selectedYears, setSelectedYears] = useState<number[]>([currentYear()]);
  const [monthlyYear, setMonthlyYear] = useState(currentYear());
  const [editing, setEditing] = useState<DividendEntry | null>(null);
  const [date, setDate] = useState(todayAsIsoDate());
  const [draftAccount, setDraftAccount] = useState<DividendAccountCode>("TFSA");
  const [symbol, setSymbol] = useState("");
  const [amount, setAmount] = useState(0);
  const [auditFrom, setAuditFrom] = useState("");
  const [auditTo, setAuditTo] = useState("");
  const [auditSymbol, setAuditSymbol] = useState("ALL");
  const [auditMinAmount, setAuditMinAmount] = useState<number | undefined>();
  const [auditMaxAmount, setAuditMaxAmount] = useState<number | undefined>();
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function storeReport(data: DividendReport) {
    setReport(data);
    const years = [...new Set(data.entries.map((entry) => Number(entry.date.slice(0, 4))))];
    const latest = years.length ? Math.max(...years) : currentYear();
    setSelectedYears((current) => { const retained = current.filter((year) => years.includes(year)); return retained.length ? retained : [latest]; });
    setMonthlyYear((current) => years.includes(current) ? current : latest);
  }

  async function refresh() {
    storeReport(await dividendsGateway.getReport());
  }

  useEffect(() => { void dividendsGateway.getReport().then(storeReport).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load dividends.")); }, []);

  const entries = useMemo(() => report?.entries.filter((entry) => account === "ALL" || entry.account === account) ?? [], [report, account]);
  const years = useMemo(() => [...new Set(entries.map((entry) => Number(entry.date.slice(0, 4))))].sort((left, right) => right - left), [entries]);
  const activeYears = selectedYears.filter((year) => years.includes(year));
  const analysisYears = activeYears.length ? activeYears : years.length ? [years[0]] : [];
  const total = entries.reduce((sum, entry) => sum + entry.amount, 0);
  const selectedYearTotal = entries.filter((entry) => analysisYears.includes(Number(entry.date.slice(0, 4)))).reduce((sum, entry) => sum + entry.amount, 0);
  const symbols = new Set(entries.filter((entry) => analysisYears.includes(Number(entry.date.slice(0, 4)))).map((entry) => entry.symbol));
  const visibleEntries = entries.filter((entry) => analysisYears.includes(Number(entry.date.slice(0, 4))));
  const symbolOptions = useMemo(() => [...new Map((report?.entries ?? []).map((entry) => [entry.symbol, entry.securityName ? `${entry.symbol} — ${entry.securityName}` : entry.symbol])).entries()].map(([value, label]) => ({ value, label })), [report]);
  const auditEntries = visibleEntries.filter((entry) => (!auditFrom || entry.date >= auditFrom) && (!auditTo || entry.date <= auditTo) && (auditSymbol === "ALL" || entry.symbol === auditSymbol) && (auditMinAmount === undefined || entry.amount >= auditMinAmount) && (auditMaxAmount === undefined || entry.amount <= auditMaxAmount));

  function toggleYear(year: number) {
    setSelectedYears((current) => current.includes(year) ? current.filter((item) => item !== year) : [...current, year].sort((left, right) => right - left));
  }

  function edit(entry: DividendEntry) {
    setEditing(entry);
    setDate(entry.date);
    setDraftAccount(entry.account);
    setSymbol(entry.symbol);
    setAmount(entry.amount);
    setMessage("");
    setError("");
  }

  function cancelEdit() {
    setEditing(null);
    setDate(todayAsIsoDate());
    setDraftAccount("TFSA");
    setSymbol("");
    setAmount(0);
  }

  async function deleteEntry(entry: DividendEntry) {
    if (!window.confirm(`Delete the ${entry.symbol} dividend of ${formatCurrency(entry.amount)} received on ${entry.date}? This keeps an audit record but removes it from totals and charts.`)) return;
    setDeletingId(entry.id);
    setError("");
    setMessage("");
    try {
      await dividendsGateway.void(entry.id);
      if (editing?.id === entry.id) cancelEdit();
      await refresh();
      setMessage("Dividend deleted from active totals. The audit record was preserved.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete dividend.");
    } finally {
      setDeletingId(null);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const draft = { date, account: draftAccount, symbol, amount };
      if (editing) {
        await dividendsGateway.correct(editing.id, draft);
        setMessage("Dividend corrected. The original record remains in the audit history.");
      } else {
        await dividendsGateway.create(draft);
        setMessage("Dividend saved.");
      }
      await refresh();
      cancelEdit();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save dividend.");
    } finally {
      setSaving(false);
    }
  }

  return <AppShell title="Dividends" description="Wealthsimple dividend income for TFSA, RRSP (Wealthsimple) and Non-registered accounts.">
    <div className="space-y-6">
      <SectionCard eyebrow={editing ? "Correct dividend" : "New dividend"} title={editing ? `Correct ${editing.symbol} dividend` : "Record received dividend"}><form onSubmit={submit} className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"><label><span className="label">Received date</span><DateFilterInput value={date} onChange={(event) => setDate(event.target.value)} required /></label><label><span className="label">Wealthsimple account</span><SearchableListInput options={report?.accounts ?? []} value={draftAccount} onValueChange={(value) => setDraftAccount(value as DividendAccountCode)} ariaLabel="Dividend account" placeholder="Choose account" required /></label><label><span className="label">Symbol</span><SearchableListInput options={symbolOptions} value={symbol} onValueChange={(value) => setSymbol(value.toUpperCase())} ariaLabel="Dividend symbol" placeholder="Search or enter a new symbol" required allowCustom /></label><label><span className="label">Amount (CAD)</span><CurrencyInput value={amount} onValueChange={setAmount} ariaLabel="Dividend amount in Canadian dollars" /></label><div className="flex flex-wrap gap-3 md:col-span-2 xl:col-span-4"><Button type="submit" disabled={saving}><Send size={16} /> {saving ? "Saving..." : editing ? "Save correction" : "Save dividend"}</Button>{editing && <Button type="button" tone="secondary" onClick={cancelEdit}><X size={16} /> Cancel correction</Button>}</div></form></SectionCard>
      {!report ? <div className="panel grid min-h-72 place-items-center rounded-2xl text-slate-400"><LoaderCircle size={22} className="animate-spin" /></div> : <>
        <SectionCard eyebrow="Dividend filters" title="Choose account"><div className="max-w-sm"><label><span className="label">Account</span><SearchableListInput options={[{ value: "ALL", label: "All Wealthsimple accounts" }, ...report.accounts]} value={account} onValueChange={(value) => setAccount(value as DividendAccountCode | "ALL")} ariaLabel="Dividend account filter" placeholder="All Wealthsimple accounts" /></label></div></SectionCard>
        <div className="grid gap-4 md:grid-cols-3"><Metric label="Total dividends" value={formatCurrency(total)} icon="total" tone={moneyTone(total, "text-lime-200")} /><Metric label={`${analysisYears.join(" + ")} dividends`} value={formatCurrency(selectedYearTotal)} icon="year" tone={moneyTone(selectedYearTotal, "text-sky-200")} /><Metric label="Symbols received" value={String(symbols.size)} icon="symbols" /></div>
        <SectionCard eyebrow="Dividend performance" title="Total dividends received by year"><AnnualChart entries={entries} accounts={report.accounts} /></SectionCard>
        <SectionCard eyebrow="Total dividend received" title="All received dividends by symbol"><SymbolTotalsChart entries={entries} accounts={report.accounts} /></SectionCard>
        <SectionCard eyebrow="Year dividend received" title={`${analysisYears.join(" vs ")} dividends by symbol`}><div className="-mt-3 mb-5"><span className="label">Years to compare</span><div className="flex flex-wrap gap-2">{years.map((item) => <Button key={item} type="button" tone={analysisYears.includes(item) ? "primary" : "secondary"} onClick={() => toggleYear(item)}>{item}</Button>)}</div><p className="mt-3 text-sm leading-6 text-slate-400">Add years to compare each symbol side by side. The monthly graph keeps its own focus year so its symbol detail remains readable.</p></div><YearSymbolChart entries={entries} years={analysisYears} /></SectionCard>
        <SectionCard eyebrow="Monthly dividends" title={`${monthlyYear} dividends by month and symbol`}><div className="mb-5 flex flex-wrap gap-2">{years.map((item) => <Button key={item} type="button" tone={monthlyYear === item ? "primary" : "secondary"} onClick={() => setMonthlyYear(item)}>{item}</Button>)}</div><MonthlyChart entries={entries} year={monthlyYear} accounts={report.accounts} /></SectionCard>
        <SectionCard eyebrow="Auditable values" title={`${auditEntries.length} received dividends`}><div className="mb-5 grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5"><label><span className="label">From</span><DateFilterInput value={auditFrom} onChange={(event) => setAuditFrom(event.target.value)} /></label><label><span className="label">To</span><DateFilterInput value={auditTo} onChange={(event) => setAuditTo(event.target.value)} /></label><label><span className="label">Symbol</span><SearchableListInput options={[{ value: "ALL", label: "All symbols" }, ...symbolOptions]} value={auditSymbol} onValueChange={setAuditSymbol} ariaLabel="Dividend symbol filter" placeholder="All symbols" /></label><label><span className="label">Amount min. (CAD)</span><OptionalCurrencyInput value={auditMinAmount} onValueChange={setAuditMinAmount} ariaLabel="Minimum dividend amount" /></label><label><span className="label">Amount max. (CAD)</span><OptionalCurrencyInput value={auditMaxAmount} onValueChange={setAuditMaxAmount} ariaLabel="Maximum dividend amount" /></label></div><div className="overflow-x-auto"><table className="min-w-[44rem] w-full text-left text-sm"><thead className="border-b border-slate-700/70 text-xs uppercase tracking-wide text-slate-500"><tr><th className="pb-3">Date</th><th className="pb-3">Symbol</th><th className="pb-3">Account</th><th className="pb-3 text-right">Amount</th><th className="pb-3 text-right">Action</th></tr></thead><tbody>{auditEntries.map((entry) => <tr key={entry.id} className="border-b border-slate-800/90 last:border-0"><td className="whitespace-nowrap py-3 text-slate-300">{entry.date}</td><td className="py-3 font-bold text-sky-200">{entry.symbol}</td><td className="py-3 text-slate-300">{report.accounts.find((item) => item.value === entry.account)?.label}</td><td className="py-3 text-right font-bold text-lime-200">{formatCurrency(entry.amount)}</td><td className="py-2 text-right"><div className="flex justify-end gap-2"><Button type="button" tone="secondary" className="min-h-8 px-2 py-1" disabled={deletingId === entry.id} onClick={() => edit(entry)}><Pencil size={14} /> Edit</Button><Button type="button" tone="danger" className="min-h-8 px-2 py-1" disabled={deletingId === entry.id} onClick={() => void deleteEntry(entry)}><Trash2 size={14} /> {deletingId === entry.id ? "Deleting..." : "Delete"}</Button></div></td></tr>)}</tbody></table></div></SectionCard>
      </>}
      {message && <p role="status" className="text-sm text-lime-200">{message}</p>}{error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    </div>
  </AppShell>;
}
