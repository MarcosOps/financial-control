"use client";

import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Legend, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CreditCard, Landmark, LoaderCircle, PiggyBank, RefreshCw, TrendingUp, Wallet } from "lucide-react";
import type { DashboardReport, ExpenseReportRow } from "@financial/contracts";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/ui/section-card";
import { CategoryBreakdownRows } from "@/components/reports/category-breakdown-rows";
import { formatCurrency, formatSignedCurrency, moneyTone } from "@/lib/currency";

function compactCurrency(value: unknown) {
  return new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", notation: "compact", maximumFractionDigits: 1 }).format(Number(value));
}

function fourDecimalPercent(value: number | null) {
  return value === null ? "—" : `${value >= 0 ? "+" : ""}${value.toFixed(4)}%`;
}

function Metric({ label, value, note, icon: Icon, tone = "text-slate-50" }: { label: string; value: string; note: string; icon: typeof Wallet; tone?: string }) {
  return <div className="panel rounded-2xl p-5"><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500"><Icon size={15} className="text-sky-300" />{label}</p><strong className={`mt-3 block text-2xl ${tone}`}>{value}</strong><p className="mt-2 text-xs leading-5 text-slate-500">{note}</p></div>;
}

function ExpensesChart({ title, rows }: { title: string; rows: ExpenseReportRow[] }) {
  const data = rows.map((row) => ({ name: row.label, Amount: row.total }));
  if (!data.length) return <p className="grid min-h-72 place-items-center text-sm text-slate-400">No expenses in this period.</p>;
  return <SectionCard eyebrow="Top expenses" title={title}><div className="h-80 min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 38, right: 10, bottom: 58, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="name" angle={-32} textAnchor="end" height={70} interval={0} tick={{ fill: "#94a3b8", fontSize: 11 }} /><YAxis tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} width={74} tick={{ fill: "#94a3b8", fontSize: 12 }} /><Tooltip formatter={(value) => formatCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Bar dataKey="Amount" fill="#a3e635" radius={[5, 5, 0, 0]}><LabelList dataKey="Amount" position="top" formatter={compactCurrency} fill="#f8fafc" fontSize={11} fontWeight={800} /></Bar></BarChart></ResponsiveContainer></div></SectionCard>;
}

function InvestmentsChart({ report }: { report: DashboardReport }) {
  const data = report.investments.map((item) => ({ name: item.name, "Net capital": item.netCapitalInvested ?? item.bookCost, "Live value": item.marketValue }));
  const capitalTotal = data.reduce((total, item) => total + item["Net capital"], 0);
  const liveTotal = data.reduce((total, item) => total + item["Live value"], 0);
  return <SectionCard eyebrow="Investment overview" title="Purchase capital vs live value"><p className="-mt-3 mb-4 text-sm leading-6 text-slate-400">Total capital invested <strong className="text-slate-200">{formatCurrency(capitalTotal)}</strong> · Total live value <strong className="text-lime-200">{formatCurrency(liveTotal)}</strong>. Each account compares the money still invested after withdrawals with its current live value.</p><div className="h-96 min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 38, right: 10, bottom: 58, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="name" angle={-28} textAnchor="end" height={76} interval={0} tick={{ fill: "#94a3b8", fontSize: 11 }} /><YAxis tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} width={76} tick={{ fill: "#94a3b8", fontSize: 12 }} /><Tooltip formatter={(value) => formatCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Legend /><Bar dataKey="Net capital" fill="#64748b" radius={[5, 5, 0, 0]}><LabelList dataKey="Net capital" position="top" formatter={compactCurrency} fill="#cbd5e1" fontSize={11} fontWeight={800} /></Bar><Bar dataKey="Live value" fill="#a3e635" radius={[5, 5, 0, 0]}><LabelList dataKey="Live value" position="top" formatter={compactCurrency} fill="#f8fafc" fontSize={11} fontWeight={800} /></Bar></BarChart></ResponsiveContainer></div></SectionCard>;
}

const allocationColors: Record<string, string> = {
  Cash: "#38bdf8",
  "Non-registered": "#a3e635",
  TFSA: "#fbbf24",
  "RRSP (Wealthsimple)": "#c084fc",
  "Group RRSP": "#fb7185",
  Crypto: "#f97316",
  "Properties (equity)": "#14b8a6",
};

function LiveAssetAllocationChart({ report }: { report: DashboardReport }) {
  const data = [
    { name: "Cash", value: Math.max(report.calculatedCash, 0) },
    ...report.investments.map((item) => ({ name: item.name, value: Math.max(item.marketValue, 0) })),
    { name: "Properties (equity)", value: Math.max(report.propertiesEquity, 0) },
  ].filter((item) => item.value > 0);
  const total = data.reduce((sum, item) => sum + item.value, 0);
  return <SectionCard eyebrow="Live allocation" title="Current assets by account"><p className="-mt-3 mb-4 text-sm leading-6 text-slate-400">Properties use equity — reported value less estimated mortgage balance. The chart shows gross assets only; Calculated net worth is gross assets less calculated credit-card debt.</p><div className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,0.85fr)]"><div className="relative h-[30rem] min-w-0"><ResponsiveContainer width="100%" height="100%"><PieChart><Tooltip formatter={(value) => formatCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius="54%" outerRadius="86%" paddingAngle={2} labelLine={false} label={({ percent }) => percent && percent >= 0.05 ? `${(percent * 100).toFixed(1)}%` : ""}>{data.map((item) => <Cell key={item.name} fill={allocationColors[item.name] ?? "#94a3b8"} stroke="#0f172a" strokeWidth={2} />)}</Pie></PieChart></ResponsiveContainer><div className="pointer-events-none absolute inset-0 grid place-items-center text-center"><div className="max-w-44"><p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Live assets</p><strong className="mt-1 block text-xl text-slate-50">{formatCurrency(total)}</strong><p className="mt-4 text-[11px] font-bold uppercase tracking-wide text-slate-500">Net worth</p><strong className="mt-1 block text-base text-lime-200">{formatCurrency(report.netWorth)}</strong><small className="mt-1 block text-xs text-rose-200">-{formatCurrency(report.calculatedCardDebt)} card debt</small></div></div></div><div><p className="mb-4 text-xs font-bold uppercase tracking-wide text-slate-500">Gross assets <strong className="ml-2 text-lg text-slate-100">{formatCurrency(total)}</strong></p><div className="space-y-2">{data.map((item) => { const allocation = total === 0 ? 0 : (item.value / total) * 100; return <div key={item.name} className="flex items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/35 px-4 py-3"><span className="flex min-w-0 items-center gap-2 font-bold text-slate-100"><i className="size-3 shrink-0 rounded-full" style={{ backgroundColor: allocationColors[item.name] ?? "#94a3b8" }} /> <span className="truncate">{item.name}</span></span><span className="shrink-0 text-right"><strong className="block text-slate-100">{formatCurrency(item.value)}</strong><small className="font-bold text-sky-200">{allocation.toFixed(2)}%</small></span></div>; })}</div></div></div></SectionCard>;
}

function PortfolioReturnChart({ report }: { report: DashboardReport }) {
  const data = [
    { name: "Investments", "Capital base": report.investmentsCapitalBase, "Net value": report.investmentsValue, "Return %": report.investmentsCapitalBase === 0 ? null : (report.investmentsLifetimeGain / report.investmentsCapitalBase) * 100 },
    { name: "Properties", "Capital base": report.propertiesCapitalBase, "Net value": report.propertiesEquity, "Return %": report.propertiesCapitalBase === 0 ? null : (report.propertiesNetCashResult / report.propertiesCapitalBase) * 100 },
  ];
  return <SectionCard eyebrow="Portfolio return" title="Net capital invested, net value and return"><p className="-mt-3 mb-4 text-sm leading-6 text-slate-400">Net value is live market value for investments and current equity for properties (reported value less mortgage balance). Property capital is mortgage and expenses less rental income retained in the property. Credit-card debt affects net worth, not this asset-return calculation.</p><div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl border border-slate-800 bg-slate-950/35 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Net capital invested</p><strong className="mt-2 block text-xl text-sky-200">{formatCurrency(report.portfolioCapitalBase)}</strong></div><div className="rounded-xl border border-slate-800 bg-slate-950/35 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Total gain</p><strong className={`mt-2 block text-xl ${moneyTone(report.totalPortfolioGain, "text-lime-200")}`}>{formatSignedCurrency(report.totalPortfolioGain)}</strong></div><div className="rounded-xl border border-slate-800 bg-slate-950/35 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Simple return</p><strong className={`mt-2 block text-xl ${moneyTone(report.totalPortfolioReturnPercent ?? 0, "text-lime-200")}`}>{fourDecimalPercent(report.totalPortfolioReturnPercent)}</strong></div></div><div className="mt-5 h-[28rem] min-w-0"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data} margin={{ top: 36, right: 18, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis yAxisId="cad" tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} width={76} tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis yAxisId="percent" orientation="right" tickFormatter={(value) => `${Number(value).toFixed(0)}%`} width={56} tick={{ fill: "#7dd3fc", fontSize: 12 }} /><Tooltip formatter={(value, name) => name === "Return %" ? fourDecimalPercent(Number(value)) : formatCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Legend /><Bar yAxisId="cad" dataKey="Capital base" fill="#64748b" radius={[5, 5, 0, 0]}><LabelList dataKey="Capital base" position="top" formatter={compactCurrency} fill="#cbd5e1" fontSize={12} fontWeight={800} /></Bar><Bar yAxisId="cad" dataKey="Net value" fill="#a3e635" radius={[5, 5, 0, 0]}><LabelList dataKey="Net value" position="top" formatter={compactCurrency} fill="#f8fafc" fontSize={12} fontWeight={800} /></Bar><Line yAxisId="percent" type="monotone" dataKey="Return %" stroke="#60a5fa" strokeWidth={3} dot={{ r: 4, fill: "#60a5fa" }} activeDot={{ r: 6 }}><LabelList dataKey="Return %" position="top" formatter={(value) => value === null ? "" : fourDecimalPercent(Number(value))} fill="#bfdbfe" fontSize={12} fontWeight={800} /></Line></ComposedChart></ResponsiveContainer></div></SectionCard>;
}

function percent(value: number | null) {
  return value === null ? "—" : `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;
}

const investmentAccounts = [
  { key: "nonRegistered", label: "Non-registered", color: "#a3e635" },
  { key: "tfsa", label: "TFSA", color: "#38bdf8" },
  { key: "rrspWealthsimple", label: "RRSP (Wealthsimple)", color: "#fbbf24" },
  { key: "groupRrsp", label: "Group RRSP", color: "#c084fc" },
  { key: "crypto", label: "Crypto", color: "#fb7185" },
] as const;

type InvestmentAccountKey = typeof investmentAccounts[number]["key"];

function TotalInvestmentsChart({ report }: { report: DashboardReport }) {
  const [selectedAccounts, setSelectedAccounts] = useState<InvestmentAccountKey[]>(investmentAccounts.map((account) => account.key));
  const selectedTotals = report.investmentHistory.map((item) => selectedAccounts.reduce((sum, key) => sum + item[key], 0));
  const data = report.investmentHistory.map((item, index) => {
    const total = selectedTotals[index];
    const previousTotal = index === 0 ? 0 : selectedTotals[index - 1];
    const annualChange = previousTotal === 0 ? null : ((total / previousTotal) - 1) * 100;
    return {
      Year: String(item.year),
      "Non-registered": item.nonRegistered,
      TFSA: item.tfsa,
      "RRSP (Wealthsimple)": item.rrspWealthsimple,
      "Group RRSP": item.groupRrsp,
      Crypto: item.crypto,
      Total: total,
      "Annual change": annualChange,
    };
  });

  function toggleAccount(key: InvestmentAccountKey) {
    setSelectedAccounts((current) => {
      if (current.includes(key)) return current.length === 1 ? current : current.filter((item) => item !== key);
      return [...current, key];
    });
  }

  const visibleAccounts = investmentAccounts.filter((account) => selectedAccounts.includes(account.key));
  return <SectionCard eyebrow="Total investments" title="Annual value by account"><p className="-mt-3 mb-4 text-sm leading-6 text-slate-400">Select one or more accounts below. The stacked total and blue annual-change line are recalculated from your selection.</p><div className="mb-5 flex flex-wrap gap-2" aria-label="Investment accounts shown in chart">{investmentAccounts.map((account) => { const selected = selectedAccounts.includes(account.key); return <button key={account.key} type="button" aria-pressed={selected} onClick={() => toggleAccount(account.key)} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition ${selected ? "border-slate-500 bg-slate-800 text-slate-100" : "border-slate-800 bg-slate-950/40 text-slate-500 hover:border-slate-700"}`}><span className="size-2.5 rounded-full" style={{ backgroundColor: account.color, opacity: selected ? 1 : 0.35 }} />{account.label}</button>; })}</div><div className="h-[29rem] min-w-0"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data} margin={{ top: 26, right: 18, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="Year" tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis yAxisId="cad" tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} width={76} tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis yAxisId="percent" orientation="right" tickFormatter={(value) => `${value}%`} width={52} tick={{ fill: "#7dd3fc", fontSize: 12 }} /><Tooltip formatter={(value, name) => name === "Annual change" ? percent(Number(value)) : formatCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} />{visibleAccounts.map((account, index) => <Bar key={account.key} yAxisId="cad" dataKey={account.label} stackId="accounts" fill={account.color} radius={index === visibleAccounts.length - 1 ? [5, 5, 0, 0] : undefined} />)}<Line yAxisId="cad" type="monotone" dataKey="Total" stroke="transparent" strokeWidth={0} dot={false} activeDot={false} isAnimationActive={false}><LabelList dataKey="Total" position="top" offset={10} formatter={compactCurrency} fill="#f8fafc" fontSize={11} fontWeight={800} /></Line><Line yAxisId="percent" type="monotone" dataKey="Annual change" stroke="#60a5fa" strokeWidth={3} dot={{ r: 4, fill: "#60a5fa" }} activeDot={{ r: 6 }}><LabelList dataKey="Annual change" position="top" formatter={(value) => value === null ? "" : percent(Number(value))} fill="#bfdbfe" fontSize={11} fontWeight={800} /></Line></ComposedChart></ResponsiveContainer></div></SectionCard>;
}

function AccountPerformanceChart({ report }: { report: DashboardReport }) {
  const [selectedAccounts, setSelectedAccounts] = useState<InvestmentAccountKey[]>(investmentAccounts.map((account) => account.key));
  const data = report.accountPerformanceHistory.map((item) => {
    const annualNetDeposited = selectedAccounts.reduce((sum, key) => sum + item.accounts[key].annualNetDeposited, 0);
    const netDeposited = selectedAccounts.reduce((sum, key) => sum + item.accounts[key].netDeposited, 0);
    const closingValue = selectedAccounts.reduce((sum, key) => sum + item.accounts[key].closingValue, 0);
    const performance = closingValue - netDeposited;
    return { Year: String(item.year), "Net deposited": annualNetDeposited, "Performance (CAD)": performance, "Closing value": closingValue, "Performance (%)": netDeposited === 0 ? null : (performance / Math.abs(netDeposited)) * 100 };
  });

  function toggleAccount(key: InvestmentAccountKey) {
    setSelectedAccounts((current) => {
      if (current.includes(key)) return current.length === 1 ? current : current.filter((item) => item !== key);
      return [...current, key];
    });
  }

  return <SectionCard eyebrow="Account performance" title="Capital vs lifetime performance"><p className="-mt-3 mb-4 text-sm leading-6 text-slate-400">Net deposited includes external contributions and investment-to-investment transfers, less cash sent out. Lifetime performance is closing value less cumulative net capital; the current year uses the latest saved snapshot.</p><div className="mb-5 flex flex-wrap gap-2" aria-label="Investment accounts shown in account performance chart">{investmentAccounts.map((account) => { const selected = selectedAccounts.includes(account.key); return <button key={account.key} type="button" aria-pressed={selected} onClick={() => toggleAccount(account.key)} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold transition ${selected ? "border-slate-500 bg-slate-800 text-slate-100" : "border-slate-800 bg-slate-950/40 text-slate-500 hover:border-slate-700"}`}><span className="size-2.5 rounded-full" style={{ backgroundColor: account.color, opacity: selected ? 1 : 0.35 }} />{account.label}</button>; })}</div><div className="mb-4 flex flex-wrap gap-x-4 gap-y-2 text-xs font-bold text-slate-400"><span className="inline-flex items-center gap-2"><i className="size-2.5 rounded-full bg-slate-400" />Net deposited</span><span className="inline-flex items-center gap-2"><i className="size-2.5 rounded-full bg-lime-400" />Gain</span><span className="inline-flex items-center gap-2"><i className="size-2.5 rounded-full bg-rose-400" />Loss</span><span className="inline-flex items-center gap-2"><i className="size-2.5 rounded-full bg-slate-100" />Closing value</span><span className="inline-flex items-center gap-2"><i className="size-2.5 rounded-full bg-blue-400" />Performance (%)</span></div><div className="h-[29rem] min-w-0"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data} margin={{ top: 26, right: 18, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="Year" tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis yAxisId="cad" tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} width={76} tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis yAxisId="percent" orientation="right" tickFormatter={(value) => `${value}%`} width={52} tick={{ fill: "#7dd3fc", fontSize: 12 }} /><Tooltip formatter={(value, name) => name === "Performance (%)" ? percent(value === null ? null : Number(value)) : formatCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Bar yAxisId="cad" dataKey="Net deposited" fill="#94a3b8" radius={[5, 5, 0, 0]} /><Bar yAxisId="cad" dataKey="Performance (CAD)" radius={[5, 5, 0, 0]}>{data.map((item) => <Cell key={item.Year} fill={item["Performance (CAD)"] >= 0 ? "#a3e635" : "#fb7185"} />)}</Bar><Line yAxisId="cad" type="monotone" dataKey="Closing value" stroke="#f8fafc" strokeWidth={2} dot={{ r: 4, fill: "#f8fafc" }} activeDot={{ r: 6 }}><LabelList dataKey="Closing value" position="top" offset={10} formatter={compactCurrency} fill="#f8fafc" fontSize={11} fontWeight={800} /></Line><Line yAxisId="percent" type="monotone" dataKey="Performance (%)" stroke="#60a5fa" strokeWidth={3} dot={{ r: 4, fill: "#60a5fa" }} activeDot={{ r: 6 }}><LabelList dataKey="Performance (%)" position="top" formatter={(value) => value === null ? "" : percent(Number(value))} fill="#bfdbfe" fontSize={11} fontWeight={800} /></Line></ComposedChart></ResponsiveContainer></div></SectionCard>;
}

export function DashboardPage() {
  const [report, setReport] = useState<DashboardReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedExpenseCategory, setSelectedExpenseCategory] = useState<string | null>(null);

  async function fetchReport(): Promise<DashboardReport> {
    const response = await fetch("/api/dashboard", { cache: "no-store" });
    const body = await response.json().catch(() => null) as DashboardReport | { error?: string } | null;
    if (!response.ok || !body || "error" in body) throw new Error((body as { error?: string } | null)?.error ?? "Could not load dashboard.");
    return body as DashboardReport;
  }

  async function load() {
    setLoading(true); setError("");
    try { setReport(await fetchReport()); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load dashboard."); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    void fetchReport()
      .then(setReport)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load dashboard."))
      .finally(() => setLoading(false));
  }, []);

  return <AppShell title="Dashboard" description="A current financial overview built from calculated balances, active ledger entries and saved investment prices.">
    {loading && !report ? <div className="grid min-h-96 place-items-center text-slate-400"><LoaderCircle className="animate-spin" size={24} /></div> : report ? <div className="space-y-6">
      <section className="overflow-hidden rounded-3xl border border-sky-300/20 bg-gradient-to-br from-sky-400/15 via-slate-950 to-lime-300/10 p-6 sm:p-8"><div className="flex flex-wrap items-start justify-between gap-5"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-sky-200">Calculated net worth{report.propertiesPositionComplete ? "" : " (partial)"}</p><div className="mt-3 flex flex-wrap items-end gap-4"><h2 className="text-4xl font-black tracking-tight text-white sm:text-5xl">{formatCurrency(report.netWorth)}</h2><div className="pb-1"><p className="text-xs font-bold uppercase tracking-wide text-sky-200">Total portfolio return</p><strong className={`text-2xl ${moneyTone(report.totalPortfolioReturnPercent ?? 0, "text-lime-200")}`}>{fourDecimalPercent(report.totalPortfolioReturnPercent)}</strong></div></div><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">Calculated cash, live investments and estimated property equity, minus calculated credit-card debt. As of {report.asOf}.</p></div><Button type="button" tone="secondary" onClick={() => void load()} disabled={loading}>{loading ? <LoaderCircle size={16} className="animate-spin" /> : <RefreshCw size={16} />}Refresh dashboard</Button></div><div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-5"><div className="rounded-xl border border-slate-700/60 bg-slate-950/35 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Calculated cash</p><strong className="mt-2 block text-xl text-sky-100">{formatCurrency(report.calculatedCash)}</strong></div><div className="rounded-xl border border-slate-700/60 bg-slate-950/35 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Investments live</p><strong className="mt-2 block text-xl text-lime-200">{formatCurrency(report.investmentsValue)}</strong></div><div className="rounded-xl border border-slate-700/60 bg-slate-950/35 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Properties value</p><strong className="mt-2 block text-xl text-lime-200">{formatCurrency(report.propertiesReportedValue)}</strong></div><div className="rounded-xl border border-slate-700/60 bg-slate-950/35 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Estimated property balance</p><strong className="mt-2 block text-xl text-rose-200">-{formatCurrency(report.propertiesMortgageDebt)}</strong></div><div className="rounded-xl border border-slate-700/60 bg-slate-950/35 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Property equity</p><strong className="mt-2 block text-xl text-lime-200">{formatCurrency(report.propertiesEquity)}</strong></div><div className="rounded-xl border border-slate-700/60 bg-slate-950/35 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Credit-card debt</p><strong className="mt-2 block text-xl text-rose-200">-{formatCurrency(report.calculatedCardDebt)}</strong></div></div></section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"><Metric label={`${report.year} income`} value={formatCurrency(report.income)} note="Active income ledger entries" icon={TrendingUp} /><Metric label={`${report.year} expenses`} value={formatCurrency(report.expenses)} note="Active expense ledger entries" icon={Wallet} tone="text-rose-200" /><Metric label="Net result" value={formatSignedCurrency(report.net)} note={report.savingsRate === null ? "No income in the selected year" : `${report.savingsRate.toFixed(1)}% savings rate`} icon={PiggyBank} tone={moneyTone(report.net, "text-lime-200")} /><Metric label="Investment value" value={formatCurrency(report.investmentsValue)} note={`${report.investments.length} account groups`} icon={Landmark} /></div>

      <div className="grid gap-6 xl:grid-cols-2"><ExpensesChart title={`${report.year} by category`} rows={report.annualTopExpenses} /><ExpensesChart title="Current month by subcategory" rows={report.monthlyTopExpenses} /></div>

      <div className="grid gap-6 xl:grid-cols-2"><SectionCard eyebrow="Category breakdown" title="Click a category for details"><CategoryBreakdownRows rows={report.expenseCategories} total={report.expenses} selected={selectedExpenseCategory} onSelect={setSelectedExpenseCategory} /></SectionCard><SectionCard eyebrow="Category detail" title={selectedExpenseCategory ? `${selectedExpenseCategory} subcategories` : "Choose a category"}>{selectedExpenseCategory ? <CategoryBreakdownRows rows={report.expenseSubcategories.filter((row) => row.category === selectedExpenseCategory)} total={report.expenseCategories.find((row) => row.label === selectedExpenseCategory)?.total ?? 0} selected={null} onSelect={() => undefined} /> : <p className="py-6 text-sm text-slate-400">Select a category to inspect its subcategories.</p>}</SectionCard></div>

      <InvestmentsChart report={report} />

      <LiveAssetAllocationChart report={report} />

      <PortfolioReturnChart report={report} />

      <TotalInvestmentsChart report={report} />

      <AccountPerformanceChart report={report} />

      <div className="grid gap-6 xl:grid-cols-2"><SectionCard eyebrow="Investment results" title="Lifetime performance by account"><div className="space-y-3">{report.investments.map((item) => <div key={item.name} className="flex items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/35 px-4 py-3"><div><p className="font-bold text-slate-100">{item.name}</p><p className="mt-1 text-xs text-slate-500">Live {formatCurrency(item.marketValue)} · Net capital {formatCurrency(item.netCapitalInvested ?? 0)}</p></div><strong className={moneyTone(item.lifetimePerformance ?? 0, "text-lime-200")}>{formatSignedCurrency(item.lifetimePerformance ?? 0)}</strong></div>)}</div></SectionCard><SectionCard eyebrow="Dividends" title="Received by Wealthsimple account"><div className="space-y-3">{report.dividends.map((item) => <div key={item.name} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/35 px-4 py-3"><p className="font-bold text-slate-100">{item.name}</p><strong className="text-amber-200">{formatCurrency(item.marketValue)}</strong></div>)}</div></SectionCard></div>

      <div className="grid gap-6 xl:grid-cols-2"><SectionCard eyebrow="Cash accounts" title="Actual vs calculated"><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b border-slate-700 text-xs uppercase tracking-wide text-slate-500"><tr><th className="pb-3">Account</th><th className="pb-3 text-right">Actual</th><th className="pb-3 text-right">Calculated</th><th className="pb-3 text-right">Difference</th></tr></thead><tbody>{report.cashBalances.map((item) => { const difference = item.actual - item.calculated; return <tr key={item.name} className="border-b border-slate-800 last:border-0"><td className="py-3 font-bold text-slate-100">{item.name}</td><td className="py-3 text-right">{formatCurrency(item.actual)}</td><td className="py-3 text-right">{formatCurrency(item.calculated)}</td><td className={`py-3 text-right font-bold ${moneyTone(difference, "text-lime-200")}`}>{formatSignedCurrency(difference)}</td></tr>; })}</tbody></table></div></SectionCard><SectionCard eyebrow="Credit cards" title="Actual vs calculated debt"><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b border-slate-700 text-xs uppercase tracking-wide text-slate-500"><tr><th className="pb-3">Card</th><th className="pb-3 text-right">Actual</th><th className="pb-3 text-right">Calculated</th><th className="pb-3 text-right">Difference</th></tr></thead><tbody>{report.cardBalances.map((item) => { const difference = item.actual - item.calculated; return <tr key={item.name} className="border-b border-slate-800 last:border-0"><td className="py-3 font-bold text-slate-100">{item.name}</td><td className="py-3 text-right">{formatCurrency(item.actual)}</td><td className="py-3 text-right">{formatCurrency(item.calculated)}</td><td className={`py-3 text-right font-bold ${moneyTone(difference, "text-lime-200")}`}>{formatSignedCurrency(difference)}</td></tr>; })}</tbody></table></div></SectionCard></div>

      {!report.propertiesPositionComplete && <p className="rounded-xl border border-amber-300/20 bg-amber-300/5 p-4 text-xs leading-5 text-amber-100">Property equity is incomplete: enter both current value and purchase value for every property in Reports → Properties.</p>}
    </div> : <p role="alert" className="text-rose-300">{error || "Could not load dashboard."}</p>}
  </AppShell>;
}
