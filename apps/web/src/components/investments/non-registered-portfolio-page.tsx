"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BadgeDollarSign, CalendarDays, Landmark, LoaderCircle, Pencil, RefreshCw, Send, Trash2, TrendingUp, X } from "lucide-react";
import type { PortfolioActivity, PortfolioActivityDraft, PortfolioDividend, PortfolioPosition, PortfolioReport } from "@financial/contracts";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { DateFilterInput } from "@/components/ui/date-filter-input";
import { SearchableListInput } from "@/components/ui/searchable-list-input";
import { SectionCard } from "@/components/ui/section-card";
import { nonRegisteredPortfolioGateway } from "@/features/investments/services/http-non-registered-portfolio-gateway";
import { cryptoPortfolioGateway } from "@/features/investments/services/http-crypto-portfolio-gateway";
import { rrspWealthsimplePortfolioGateway } from "@/features/investments/services/http-rrsp-wealthsimple-portfolio-gateway";
import { tfsaPortfolioGateway } from "@/features/investments/services/http-tfsa-portfolio-gateway";
import { formatCurrency, formatSignedCurrency, moneyTone } from "@/lib/currency";

const colors = ["#7dd3fc", "#a3e635", "#c084fc", "#fbbf24", "#fb7185", "#2dd4bf", "#fb923c", "#818cf8"];
type PortfolioAccount = "NON_REGISTERED" | "TFSA" | "RRSP_WEALTHSIMPLE" | "CRYPTO";
const portfolioGateways = {
  NON_REGISTERED: {
    getReport: nonRegisteredPortfolioGateway.getNonRegisteredReport,
    create: nonRegisteredPortfolioGateway.createNonRegisteredActivity,
    correct: nonRegisteredPortfolioGateway.correctNonRegisteredActivity,
    void: nonRegisteredPortfolioGateway.voidNonRegisteredActivity,
    refreshQuotes: nonRegisteredPortfolioGateway.refreshNonRegisteredQuotes,
  },
  TFSA: tfsaPortfolioGateway,
  RRSP_WEALTHSIMPLE: rrspWealthsimplePortfolioGateway,
  CRYPTO: cryptoPortfolioGateway,
};

function today() { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; }
function compactCurrency(value: unknown) { return new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", notation: "compact", maximumFractionDigits: 1 }).format(Number(value)); }
function percent(value?: number) { return value === undefined ? "—" : `${(value * 100).toFixed(2)}%`; }
function yearsSince(date?: string) { return date ? ((Date.now() - new Date(`${date}T12:00:00`).getTime()) / (365.25 * 24 * 60 * 60 * 1000)).toFixed(1) : undefined; }

function Metric({ label, value, note, tone = "text-slate-50", icon }: { label: string; value: string; note: string; tone?: string; icon: "value" | "return" | "dividend" | "cost" }) {
  const Icon = icon === "value" ? Landmark : icon === "return" ? TrendingUp : icon === "dividend" ? BadgeDollarSign : CalendarDays;
  return <div className="panel rounded-2xl p-5"><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500"><Icon size={15} className="text-sky-300" />{label}</p><strong className={`mt-3 block text-2xl ${tone}`}>{value}</strong><p className="mt-2 text-xs text-slate-500">{note}</p></div>;
}

function AnnualPerformanceChart({ report }: { report: PortfolioReport }) {
  const annualValues = [...new Map(report.snapshots.map((item) => [item.date.slice(0, 4), item])).entries()].map(([year, item]) => ({ year, marketValue: item.marketValue }));
  const data = annualValues.map((item, index) => ({
    year: item.year,
    "Market value": item.marketValue,
    "Annual performance": index === 0 || annualValues[index - 1].marketValue === 0
      ? undefined
      : ((item.marketValue / annualValues[index - 1].marketValue) - 1) * 100,
  }));
  if (!data.length) return <p className="grid min-h-80 place-items-center text-sm text-slate-400">The first successful price refresh creates the baseline. Future refreshes build this account-performance history automatically.</p>;
  return <div className="h-96 min-w-0"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data} margin={{ top: 40, right: 16, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="year" tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis yAxisId="value" tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={76} /><YAxis yAxisId="performance" orientation="right" tickFormatter={(value) => `${Number(value).toFixed(0)}%`} tick={{ fill: "#c084fc", fontSize: 12 }} width={58} /><Tooltip formatter={(value, name) => name === "Annual performance" ? [`${Number(value).toFixed(2)}%`, "Annual performance"] : [formatCurrency(Number(value)), "Market value"]} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Legend /><Bar yAxisId="value" dataKey="Market value" fill="#a3e635" radius={[5, 5, 0, 0]}><LabelList dataKey="Market value" position="top" formatter={compactCurrency} fill="#f8fafc" fontSize={12} fontWeight={800} /></Bar><Line yAxisId="performance" type="monotone" dataKey="Annual performance" stroke="#c084fc" strokeWidth={3} dot={{ r: 4, fill: "#c084fc" }} activeDot={{ r: 6 }}><LabelList dataKey="Annual performance" position="top" formatter={(value) => value === undefined ? "" : `${Number(value).toFixed(1)}%`} fill="#e9d5ff" fontSize={11} fontWeight={800} /></Line></ComposedChart></ResponsiveContainer></div>;
}

function MonthlySnapshotChart({ report }: { report: PortfolioReport }) {
  const year = new Date().getFullYear();
  const data = [...new Map(report.snapshots.filter((item) => item.date.startsWith(`${year}-`)).map((item) => [item.date.slice(0, 7), item])).entries()].map(([month, item]) => ({ month: new Intl.DateTimeFormat("en-CA", { month: "short" }).format(new Date(`${month}-02T12:00:00`)), "Market value": item.marketValue }));
  if (!data.length) return <p className="grid min-h-80 place-items-center text-sm text-slate-400">No {year} month-end market value has been saved yet.</p>;
  return <div className="h-96 min-w-0"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data} margin={{ top: 42, right: 10, bottom: 8, left: 0 }}><defs><linearGradient id="non-registered-market-gradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7dd3fc" stopOpacity={0.52} /><stop offset="100%" stopColor="#7dd3fc" stopOpacity={0.03} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="month" tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={76} /><Tooltip formatter={(value) => formatCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Legend /><Area type="monotone" dataKey="Market value" stroke="#7dd3fc" strokeWidth={3} fill="url(#non-registered-market-gradient)" dot={{ r: 4, fill: "#7dd3fc" }} activeDot={{ r: 6 }}><LabelList dataKey="Market value" position="top" formatter={compactCurrency} fill="#f8fafc" fontSize={12} fontWeight={800} /></Area></AreaChart></ResponsiveContainer></div>;
}

function MonthlyDividendChart({ entries }: { entries: PortfolioDividend[] }) {
  const years = [...new Set(entries.map((entry) => Number(entry.date.slice(0, 4))))].sort((left, right) => right - left);
  const [year, setYear] = useState(years[0] ?? new Date().getFullYear());
  const [selectedSymbols, setSelectedSymbols] = useState<string[]>([]);
  const activeYear = years.includes(year) ? year : years[0];
  const yearEntries = entries.filter((entry) => Number(entry.date.slice(0, 4)) === activeYear);
  const symbols = [...new Set(yearEntries.map((entry) => entry.symbol))].sort();
  const visibleSymbols = selectedSymbols.length ? symbols.filter((symbol) => selectedSymbols.includes(symbol)) : symbols;
  const data = Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;
    const values = Object.fromEntries(visibleSymbols.map((symbol) => [symbol, yearEntries.filter((entry) => entry.symbol === symbol && Number(entry.date.slice(5, 7)) === month).reduce((sum, entry) => sum + entry.amount, 0)]));
    return { month: new Intl.DateTimeFormat("en-CA", { month: "short" }).format(new Date(2000, index, 1)), Total: Object.values(values).reduce((sum, value) => sum + value, 0), ...values };
  });
  if (!entries.length) return <p className="grid min-h-80 place-items-center text-sm text-slate-400">No dividends are available for this account.</p>;
  return <div className="min-w-0"><div className="mb-5 flex flex-wrap gap-2">{years.map((item) => <Button key={item} type="button" tone={item === activeYear ? "primary" : "secondary"} className="min-h-8 px-3 py-1.5" onClick={() => setYear(item)}>{item}</Button>)}</div><div className="h-[30rem]"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 42, right: 10, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="month" tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={72} /><Tooltip formatter={(value) => formatCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} />{visibleSymbols.map((symbol, index) => <Bar key={symbol} dataKey={symbol} stackId="dividend" fill={colors[symbols.indexOf(symbol) % colors.length]} />)}<Line type="monotone" dataKey="Total" stroke="#f8fafc" strokeWidth={3} dot={{ r: 3 }}><LabelList dataKey="Total" position="top" formatter={compactCurrency} fill="#f8fafc" fontSize={12} fontWeight={800} /></Line></BarChart></ResponsiveContainer></div><div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-800 pt-4">{symbols.map((symbol, index) => { const active = !selectedSymbols.length || selectedSymbols.includes(symbol); return <button key={symbol} type="button" aria-pressed={active} onClick={() => setSelectedSymbols((current) => current.includes(symbol) ? current.filter((item) => item !== symbol) : [...current, symbol])} className={`inline-flex items-center gap-2 text-xs font-bold ${active ? "text-slate-100" : "text-slate-600 line-through"}`}><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colors[index % colors.length] }} />{symbol}</button>; })}</div></div>;
}

function PositionChart({ positions }: { positions: PortfolioPosition[] }) {
  const data = positions.filter((position) => position.marketValue !== undefined).map((position) => ({
    symbol: position.symbol,
    "Total return (CAD)": (position.valueWithDividends ?? 0) - position.bookCost,
    "Total return %": (position.totalReturnPercent ?? 0) * 100,
  }));
  if (!data.length) return <p className="grid min-h-80 place-items-center text-sm text-slate-400">Refresh prices to see performance by position.</p>;
  return <div className="h-[28rem] min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 40, right: 10, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="symbol" tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis yAxisId="cad" tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={76} /><YAxis yAxisId="percent" orientation="right" tickFormatter={(value) => `${Number(value).toFixed(0)}%`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={58} /><Tooltip formatter={(value, name) => name === "Total return %" ? `${Number(value).toFixed(2)}%` : formatSignedCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Legend /><Bar yAxisId="cad" dataKey="Total return (CAD)" radius={[4, 4, 0, 0]}>{data.map((item) => <Cell key={item.symbol} fill={item["Total return (CAD)"] >= 0 ? "#a3e635" : "#fb7185"} />)}<LabelList dataKey="Total return (CAD)" position="top" formatter={compactCurrency} fill="#f8fafc" fontSize={12} fontWeight={800} /></Bar><Line yAxisId="percent" type="monotone" dataKey="Total return %" stroke="#7dd3fc" strokeWidth={3} dot={{ r: 4, fill: "#7dd3fc" }} activeDot={{ r: 6 }} /></BarChart></ResponsiveContainer></div>;
}

function AllocationChart({ positions }: { positions: PortfolioPosition[] }) {
  const data = positions.filter((position) => position.marketValue !== undefined).map((position) => ({ symbol: position.symbol, marketValue: position.marketValue ?? 0, allocation: position.allocation ?? 0 }));
  if (!data.length) return <p className="grid min-h-80 place-items-center text-sm text-slate-400">Refresh prices to calculate allocation from current market values.</p>;
  return <div className="h-[28rem] min-w-0"><ResponsiveContainer width="100%" height="100%"><PieChart><Tooltip formatter={(value, _name, item) => [`${formatCurrency(Number(value))} · ${((Number(item.payload?.allocation ?? 0)) * 100).toFixed(2)}%`, "Market value"]} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Legend verticalAlign="bottom" /><Pie data={data} dataKey="marketValue" nameKey="symbol" cx="50%" cy="45%" innerRadius="48%" outerRadius="76%" paddingAngle={2} label={({ name, percent }) => `${String(name)} ${(Number(percent) * 100).toFixed(1)}%`} labelLine={{ stroke: "#64748b" }}>{data.map((item, index) => <Cell key={item.symbol} fill={colors[index % colors.length]} />)}</Pie></PieChart></ResponsiveContainer></div>;
}

function DividendByPositionChart({ positions }: { positions: PortfolioPosition[] }) {
  const data = positions.filter((position) => position.dividends > 0).map((position) => ({ symbol: position.symbol, Dividends: position.dividends })).sort((left, right) => right.Dividends - left.Dividends);
  if (!data.length) return <p className="grid min-h-80 place-items-center text-sm text-slate-400">No active-position dividends are available yet.</p>;
  return <div className="h-[28rem] min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 40, right: 10, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="symbol" tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={72} /><Tooltip formatter={(value) => formatCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Bar dataKey="Dividends" fill="#a3e635" radius={[5, 5, 0, 0]}><LabelList dataKey="Dividends" position="top" formatter={compactCurrency} fill="#f8fafc" fontSize={12} fontWeight={800} /></Bar></BarChart></ResponsiveContainer></div>;
}

export function InvestmentPortfolioPage({ account }: { account: PortfolioAccount }) {
  const gateway = portfolioGateways[account];
  const isCrypto = account === "CRYPTO";
  const accountLabel = account === "TFSA" ? "TFSA" : account === "RRSP_WEALTHSIMPLE" ? "RRSP (Wealthsimple)" : isCrypto ? "Crypto" : "Non-registered";
  const [report, setReport] = useState<PortfolioReport | null>(null);
  const [date, setDate] = useState(today());
  const [kind, setKind] = useState<"BUY" | "SELL">("BUY");
  const [symbol, setSymbol] = useState("");
  const [quantity, setQuantity] = useState(0);
  const [unitPrice, setUnitPrice] = useState(0);
  const [auditFrom, setAuditFrom] = useState("");
  const [auditTo, setAuditTo] = useState("");
  const [auditKind, setAuditKind] = useState<"ALL" | "BUY" | "SELL">("ALL");
  const [auditSymbol, setAuditSymbol] = useState("ALL");
  const [editing, setEditing] = useState<PortfolioActivity | null>(null);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function store(next: PortfolioReport) { setReport(next); }
  async function load() { store(await gateway.getReport()); }

  useEffect(() => {
    void gateway.getReport().then((initial) => {
      store(initial);
      setRefreshing(true);
      void gateway.refreshQuotes().then(store).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not refresh prices.")).finally(() => setRefreshing(false));
    }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : `Could not load ${accountLabel} portfolio.`));
  }, [accountLabel, gateway]);

  async function refreshQuotes(initial = false) {
    setRefreshing(true); if (!initial) { setMessage(""); setError(""); }
    try { store(await gateway.refreshQuotes()); if (!initial) setMessage("Prices refreshed and today’s portfolio snapshot was saved."); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not refresh prices."); }
    finally { setRefreshing(false); }
  }

  function clearDraft() { setEditing(null); setDate(today()); setKind("BUY"); setSymbol(""); setQuantity(0); setUnitPrice(0); }
  function edit(item: PortfolioActivity) {
    if (item.kind !== "BUY" && item.kind !== "SELL") { setError("Only buy and sell entries can be corrected here. Corporate, fee and tax entries remain visible for audit."); return; }
    setEditing(item); setDate(item.date); setKind(item.kind); setSymbol(item.symbol ?? ""); setQuantity(Math.abs(item.quantity ?? 0)); setUnitPrice(item.unitPrice ?? 0); setMessage(""); setError("");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setMessage(""); setError("");
    try {
      const draft: PortfolioActivityDraft = { date, kind, symbol, securityName: "", quantity, unitPrice, commission: 0 };
      store(editing ? await gateway.correct(editing.id, draft) : await gateway.create(draft));
      setMessage(editing ? "Trade corrected. The original remains in audit history." : "Trade recorded."); clearDraft();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save trade."); } finally { setSaving(false); }
  }
  async function remove(item: PortfolioActivity) {
    if (!window.confirm(`Delete this ${item.kind} entry from ${item.date}? The audit record will be preserved.`)) return;
    setDeleting(item.id); setMessage(""); setError("");
    try { await gateway.void(item.id); await load(); if (editing?.id === item.id) clearDraft(); setMessage("Entry deleted from active totals. The audit record was preserved."); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not delete entry."); } finally { setDeleting(null); }
  }
  const summary = report?.summary;
  const costEstimate = quantity * unitPrice;
  const tradeActivities = useMemo(() => report?.activities.filter((item) => item.kind === "BUY" || item.kind === "SELL") ?? [], [report]);
  const symbolOptions = useMemo(() => [...new Map((report?.activities ?? []).flatMap((item) => item.symbol ? [[item.symbol, item.securityName ? `${item.symbol} — ${item.securityName}` : item.symbol] as const] : [])).entries()].map(([value, label]) => ({ value, label })), [report]);
  const tradeSymbols = useMemo(() => [...new Set(tradeActivities.map((item) => item.symbol).filter((value): value is string => Boolean(value)))].sort(), [tradeActivities]);
  const visibleTradeActivities = useMemo(() => tradeActivities.filter((item) =>
    (!auditFrom || item.date >= auditFrom) &&
    (!auditTo || item.date <= auditTo) &&
    (auditKind === "ALL" || item.kind === auditKind) &&
    (auditSymbol === "ALL" || item.symbol === auditSymbol),
  ), [auditFrom, auditKind, auditSymbol, auditTo, tradeActivities]);
  const positions = report?.positions ?? [];
  const oldestPosition = positions.filter((position) => position.firstBuyDate).sort((left, right) => left.firstBuyDate!.localeCompare(right.firstBuyDate!))[0];
  const gainPositions = positions.filter((position) => (position.returnAmount ?? 0) > 0).length;
  const lossPositions = positions.filter((position) => (position.returnAmount ?? 0) < 0).length;
  const totalShares = positions.reduce((sum, position) => sum + position.shares, 0);
  return <AppShell title={accountLabel} description={isCrypto ? "Crypto positions, CAD cost basis, current market value and auditable buy/sell activity." : `Wealthsimple ${accountLabel} account: trades, adjusted cost base, current market value, dividends, fees and tax.`}>
    <div className="space-y-6">
      <SectionCard eyebrow={editing ? "Correct trade" : "New trade"} title={editing ? `Correct ${editing.symbol} ${editing.kind}` : "Record buy or sell"}>
        <p className="-mt-3 mb-5 max-w-4xl text-sm leading-6 text-slate-400">Purchases and sales update the active shares and weighted-average adjusted cost base.{isCrypto ? " The opening positions come from the verified CRYPTO summary in the workbook." : " Wealthsimple imports already include non-cash adjustments, fees and taxes in the auditable ledger below."}</p>
        <form className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" onSubmit={submit}>
          <label><span className="label">Trade date</span><DateFilterInput value={date} onChange={(event) => setDate(event.target.value)} required /></label>
          <label><span className="label">Type</span><SearchableListInput options={[{ value: "BUY", label: "Buy" }, { value: "SELL", label: "Sell" }]} value={kind} onValueChange={(value) => setKind(value as "BUY" | "SELL")} ariaLabel="Trade type" placeholder="Choose trade type" required /></label>
          <label><span className="label">Symbol</span><SearchableListInput options={symbolOptions} value={symbol} onValueChange={(value) => setSymbol(value.toUpperCase())} ariaLabel="Investment symbol" placeholder="Search or enter a new symbol" required allowCustom /></label>
          <label><span className="label">Shares</span><input className="field" type="number" min="0" step="0.00000001" value={quantity || ""} onChange={(event) => setQuantity(Number(event.target.value))} required /></label>
          <label><span className="label">Price per share (CAD)</span><CurrencyInput value={unitPrice} onValueChange={setUnitPrice} ariaLabel="Trade unit price in Canadian dollars" /></label>
          <div className="rounded-xl border border-slate-800 bg-slate-950/40 px-4 py-3"><p className="label">{kind === "BUY" ? "Estimated purchase cost" : "Estimated sale proceeds"}</p><strong className="text-slate-100">{formatCurrency(costEstimate)}</strong></div>
          <div className="flex flex-wrap gap-3 xl:col-span-4"><Button type="submit" disabled={saving}>{saving ? <LoaderCircle size={16} className="animate-spin" /> : <Send size={16} />}{editing ? "Save correction" : "Record trade"}</Button>{editing && <Button type="button" tone="secondary" onClick={clearDraft}><X size={16} />Cancel</Button>}</div>
        </form>
      </SectionCard>

      <SectionCard eyebrow="General information" title={`${accountLabel} account summary`}><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-400">Prices refresh once when this page opens. Use the button only when you want a new saved market snapshot.</p><Button type="button" tone="secondary" disabled={refreshing} onClick={() => void refreshQuotes()}>{refreshing ? <LoaderCircle size={16} className="animate-spin" /> : <RefreshCw size={16} />}Refresh prices</Button></div><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"><Metric label="Market value" value={summary?.marketValue === undefined ? "Awaiting prices" : formatCurrency(summary.marketValue)} note={`${summary?.positionsWithQuotes ?? 0} of ${summary?.activePositions ?? 0} active positions priced`} icon="value" /><Metric label="Available for trade" value={formatCurrency(summary?.availableToTrade ?? 0)} note="Cash currently available inside this investment account" icon="value" /><Metric label="Book cost" value={formatCurrency(summary?.bookCost ?? 0)} note={isCrypto ? "Verified cost of the active CRYPTO summary positions" : "Active adjusted cost base after sales and return of capital"} icon="cost" /><Metric label="Total return" value={summary?.totalReturn === undefined ? "Awaiting prices" : formatSignedCurrency(summary.totalReturn)} tone={moneyTone(summary?.totalReturn ?? 0, "text-lime-200")} note={isCrypto ? "Current market value less verified cost basis" : "Market return plus dividends"} icon="return" /><Metric label="Growth / loss" value={percent(summary?.totalReturnPercent)} tone={moneyTone(summary?.totalReturnPercent ?? 0, "text-lime-200")} note="Total return as a percentage of book cost" icon="return" />{!isCrypto && <><Metric label="Portfolio age" value={oldestPosition?.firstBuyDate ? `${yearsSince(oldestPosition.firstBuyDate)} years` : "—"} note={oldestPosition?.firstBuyDate ? `Oldest position: ${oldestPosition.firstBuyDate}` : "No dated position"} icon="value" /><Metric label="Holding positions" value={String(positions.length)} note={`${gainPositions} gain · ${lossPositions} loss`} icon="value" /><Metric label="Total shares" value={totalShares.toLocaleString("en-CA", { maximumFractionDigits: 6 })} note="All active shares across positions" icon="value" /><Metric label="Dividends received" value={formatCurrency(summary?.dividends ?? 0)} note="Active-position dividends from the shared dividend ledger" icon="dividend" /><Metric label="Fees paid" value={formatCurrency(summary?.feesPaid ?? 0)} note="Management fees and trade commissions in this account" icon="cost" /><Metric label="Taxes paid" value={formatCurrency(summary?.taxPaid ?? 0)} note="Tax entries reported by Wealthsimple, including non-resident tax" icon="cost" /></>}</div>{report?.quoteWarnings?.length ? <div role="status" className="mt-4 rounded-xl border border-amber-300/30 bg-amber-300/5 p-3 text-sm leading-6 text-amber-100"><strong>Some prices were not updated.</strong><br />The latest saved prices remain visible. Refresh later to try again.</div> : null}{summary?.quoteUpdatedAt && <p className="mt-4 text-xs text-slate-500">Latest saved price: {new Date(summary.quoteUpdatedAt).toLocaleString("en-CA")}. All portfolio values use CAD; Yahoo Finance provides both prices and the USD/CAD conversion quote.</p>}</SectionCard>

      <SectionCard eyebrow="Capital lens" title="Lifetime performance">
        <div className="grid gap-4 md:grid-cols-2">
          <Metric label="Net capital invested" value={formatCurrency(summary?.netCapitalInvested ?? 0)} note="Contributions and investment transfers in, less cash transferred out" icon="cost" />
          <Metric label="Lifetime performance" value={summary?.lifetimePerformance === undefined ? "Awaiting prices" : formatSignedCurrency(summary.lifetimePerformance)} tone={moneyTone(summary?.lifetimePerformance ?? 0, "text-lime-200")} note="Current market value less net capital invested" icon="return" />
        </div>
      </SectionCard>

      <SectionCard eyebrow="Synthetic positions" title={`${report?.positions.length ?? 0} active securities`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[90rem] text-left text-sm">
            <thead className="border-b border-slate-700/70 text-xs uppercase tracking-wide text-slate-500"><tr>
              <th className="pb-3">Symbol</th><th className="pb-3">First<br />purchase</th><th className="pb-3 text-right">Age</th><th className="pb-3 text-right">Shares</th><th className="pb-3 text-right">Avg<br />purchased</th><th className="pb-3 text-right">Live<br />(CAD)</th><th className="pb-3 text-right">Total<br />purchased</th><th className="pb-3 text-right">Allocation</th><th className="pb-3 text-right">Book<br />cost</th><th className="pb-3 text-right">Return</th><th className="pb-3 text-right">Return %</th><th className="pb-3 text-right">Dividend</th><th className="pb-3 text-right">Dividend %</th><th className="pb-3 text-right">Value +<br />dividend</th><th className="pb-3 text-right">Total<br />return %</th><th className="pb-3 text-right">Growth<br />/ year</th>
            </tr></thead>
            <tbody>{report?.positions.map((position) => <tr key={position.symbol} className="border-b border-slate-800/90 last:border-0">
              <td className="py-3 font-bold text-sky-200" title={position.securityName ?? position.symbol}>{position.symbol}</td>
              <td className="whitespace-nowrap py-3 text-slate-300">{position.firstBuyDate ?? "Corporate action"}</td>
              <td className="py-3 text-right">{position.firstBuyDate ? `${yearsSince(position.firstBuyDate)} yr` : "—"}</td>
              <td className="py-3 text-right text-slate-200">{position.shares.toLocaleString("en-CA", { maximumFractionDigits: 6 })}</td>
              <td className="py-3 text-right">{formatCurrency(position.averagePurchased)}</td>
              <td className="py-3 text-right">{position.livePriceCad === undefined ? "—" : <><p>{formatCurrency(position.livePriceCad)}</p>{position.quoteCurrency && position.quoteCurrency !== "CAD" ? <p className="text-xs text-slate-500">{formatCurrency(position.livePrice ?? 0)} {position.quoteCurrency}</p> : null}</>}</td>
              <td className="py-3 text-right">{formatCurrency(position.totalPurchased)}</td><td className="py-3 text-right">{percent(position.allocation)}</td><td className="py-3 text-right">{formatCurrency(position.bookCost)}</td>
              <td className={`py-3 text-right font-bold ${moneyTone(position.returnAmount ?? 0, "text-slate-200")}`}>{position.returnAmount === undefined ? "—" : formatSignedCurrency(position.returnAmount)}</td><td className={`py-3 text-right font-bold ${moneyTone(position.returnPercent ?? 0, "text-slate-200")}`}>{percent(position.returnPercent)}</td><td className="py-3 text-right text-amber-200">{formatCurrency(position.dividends)}</td><td className="py-3 text-right">{percent(position.dividendPercent)}</td><td className="py-3 text-right">{position.valueWithDividends === undefined ? "—" : formatCurrency(position.valueWithDividends)}</td><td className={`py-3 text-right font-bold ${moneyTone(position.totalReturnPercent ?? 0, "text-slate-200")}`}>{percent(position.totalReturnPercent)}</td><td className={`py-3 text-right font-bold ${moneyTone(position.annualGrowthPercent ?? 0, "text-slate-200")}`}>{percent(position.annualGrowthPercent)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </SectionCard>

      <div className="grid gap-6 xl:grid-cols-2"><SectionCard eyebrow="Account performance life" title="Year-end portfolio value"><AnnualPerformanceChart report={report ?? { account, summary: {} as PortfolioReport["summary"], positions: [], activities: [], snapshots: [], dividendEntries: [] }} /><p className="mt-3 text-xs leading-5 text-slate-500">Historical closes are preserved when available; future refreshes save new snapshots without replacing them.</p></SectionCard><SectionCard eyebrow="Monthly performance" title="Latest saved value in each month"><MonthlySnapshotChart report={report ?? { account, summary: {} as PortfolioReport["summary"], positions: [], activities: [], snapshots: [], dividendEntries: [] }} /></SectionCard></div>
      <div className="grid gap-6 xl:grid-cols-2"><SectionCard eyebrow="Performance by security" title="Total return in CAD and percentage"><PositionChart positions={report?.positions ?? []} /></SectionCard><SectionCard eyebrow="Allocation" title="Current market-value allocation"><AllocationChart positions={report?.positions ?? []} /></SectionCard></div>
      {!isCrypto && <><SectionCard eyebrow="Dividends by security" title="Received dividends for active positions"><DividendByPositionChart positions={report?.positions ?? []} /></SectionCard><SectionCard eyebrow="Monthly dividends" title="Dividends by month and symbol"><MonthlyDividendChart entries={report?.dividendEntries ?? []} /></SectionCard></>}

      <SectionCard eyebrow="Auditable values" title={`${visibleTradeActivities.length} of ${tradeActivities.length} buy and sell entries`}>
        <p className="-mt-3 mb-5 text-sm text-slate-400">Each trade can be corrected or deleted. Fees, taxes, return-of-capital and corporate adjustments are preserved in the imported audit trail and affect the calculations above.</p>
        <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label><span className="label">From</span><DateFilterInput className="whitespace-nowrap" value={auditFrom} onChange={(event) => setAuditFrom(event.target.value)} /></label>
          <label><span className="label">To</span><DateFilterInput className="whitespace-nowrap" value={auditTo} onChange={(event) => setAuditTo(event.target.value)} /></label>
          <label><span className="label">Buy / sell</span><SearchableListInput options={[{ value: "ALL", label: "All trades" }, { value: "BUY", label: "Buy" }, { value: "SELL", label: "Sell" }]} value={auditKind} onValueChange={(value) => setAuditKind(value as "ALL" | "BUY" | "SELL")} ariaLabel="Trade type filter" placeholder="All trades" /></label>
          <label><span className="label">Symbol</span><SearchableListInput options={[{ value: "ALL", label: "All symbols" }, ...tradeSymbols.map((item) => ({ value: item, label: item }))]} value={auditSymbol} onValueChange={setAuditSymbol} ariaLabel="Trade symbol filter" placeholder="All symbols" /></label>
        </div>
        <div className="overflow-x-auto"><table className="w-full min-w-[58rem] text-left text-sm [&_th]:px-3 [&_td]:px-3"><thead className="border-b border-slate-700/70 text-xs uppercase tracking-wide text-slate-500"><tr><th className="pb-3">Date</th><th className="pb-3">Type</th><th className="pb-3">Symbol</th><th className="pb-3">Name</th><th className="pb-3 text-right">Shares</th><th className="pb-3 text-right">Price</th><th className="pb-3 text-right">Cash amount</th><th className="pb-3 text-right">Action</th></tr></thead><tbody>{visibleTradeActivities.length ? visibleTradeActivities.map((item) => <tr key={item.id} className="border-b border-slate-800/90 last:border-0"><td className="whitespace-nowrap py-3 text-slate-300">{item.date}</td><td className={`py-3 font-bold ${item.kind === "BUY" ? "text-sky-200" : "text-amber-200"}`}>{item.kind}</td><td className="py-3 font-bold text-sky-200">{item.symbol}</td><td className="py-3 text-slate-300">{item.securityName}</td><td className="py-3 text-right">{item.quantity === undefined ? "—" : Math.abs(item.quantity).toLocaleString("en-CA", { maximumFractionDigits: 6 })}</td><td className="py-3 text-right">{item.unitPrice === undefined ? "—" : formatCurrency(item.unitPrice)}</td><td className={`py-3 text-right font-bold ${item.cashAmount < 0 ? "text-rose-200" : "text-lime-200"}`}>{formatSignedCurrency(item.cashAmount)}</td><td className="py-2 text-right"><div className="flex justify-end gap-2"><Button type="button" tone="secondary" className="min-h-8 px-2 py-1" disabled={deleting === item.id} onClick={() => edit(item)}><Pencil size={14} />Edit</Button><Button type="button" tone="danger" className="min-h-8 px-2 py-1" disabled={deleting === item.id} onClick={() => void remove(item)}><Trash2 size={14} />{deleting === item.id ? "Deleting..." : "Delete"}</Button></div></td></tr>) : <tr><td colSpan={8} className="py-8 text-center text-slate-400">No trades match these filters.</td></tr>}</tbody></table></div>
      </SectionCard>
      {message && <p role="status" className="text-sm text-lime-200">{message}</p>}{error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    </div>
  </AppShell>;
}

export function NonRegisteredPortfolioPage() { return <InvestmentPortfolioPage account="NON_REGISTERED" />; }
export function TfsaPortfolioPage() { return <InvestmentPortfolioPage account="TFSA" />; }
export function RrspWealthsimplePortfolioPage() { return <InvestmentPortfolioPage account="RRSP_WEALTHSIMPLE" />; }
export function CryptoPortfolioPage() { return <InvestmentPortfolioPage account="CRYPTO" />; }
