"use client";

import { useEffect, useState } from "react";
import { Area, AreaChart, Bar, CartesianGrid, ComposedChart, LabelList, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CircleDollarSign, Landmark, LoaderCircle, PiggyBank } from "lucide-react";
import type { BalanceOfYearsReport } from "@financial/contracts";
import { AppShell } from "@/components/layout/app-shell";
import { SectionCard } from "@/components/ui/section-card";
import { formatCurrency, formatSignedCurrency, moneyTone } from "@/lib/currency";
import { reportsGateway } from "@/features/reports/services/http-reports-gateway";

const categoryColors = ["#38bdf8", "#a3e635", "#fbbf24", "#c084fc", "#fb7185", "#2dd4bf", "#fb923c", "#818cf8", "#f472b6", "#4ade80", "#facc15", "#60a5fa", "#e879f9", "#34d399", "#f87171", "#94a3b8"];

function percent(value: number | null) {
  return value === null ? "N/A" : `${value.toFixed(1)}%`;
}

function formatChartTotal(value: unknown) {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(Number(value));
}

function Metric({ label, value, icon, tone = "text-slate-50" }: { label: string; value: string; icon: "income" | "savings" | "expenses"; tone?: string }) {
  const Icon = icon === "income" ? CircleDollarSign : icon === "savings" ? PiggyBank : Landmark;
  return <div className="panel rounded-2xl p-5"><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500"><Icon size={15} className="text-sky-300" /> {label}</p><strong className={`mt-3 block text-2xl ${tone}`}>{value}</strong></div>;
}

function IncomeChart({ report }: { report: BalanceOfYearsReport }) {
  const data = report.years.map((item) => ({
    year: String(item.year),
    Income: item.income,
    "Income growth": item.incomeGrowthPercent,
    "Average growth": report.averageIncomeGrowthPercent,
  }));
  return <div className="h-96 min-w-0"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data} margin={{ top: 38, right: 8, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="year" tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis yAxisId="money" tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={74} /><YAxis yAxisId="percent" orientation="right" tickFormatter={(value) => `${Number(value).toFixed(0)}%`} tick={{ fill: "#c084fc", fontSize: 12 }} width={54} /><Tooltip formatter={(value, name) => name === "Income" ? formatCurrency(Number(value)) : percent(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Legend /><Bar yAxisId="money" dataKey="Income" fill="#a3e635" radius={[5, 5, 0, 0]}><LabelList dataKey="Income" position="top" formatter={formatChartTotal} fill="#f8fafc" fontSize={13} fontWeight={800} /></Bar><Line yAxisId="percent" type="monotone" dataKey="Income growth" stroke="#c084fc" strokeWidth={3} dot={{ r: 3 }} connectNulls /><Line yAxisId="percent" type="monotone" dataKey="Average growth" stroke="#94a3b8" strokeWidth={2} strokeDasharray="5 5" dot={false} /></ComposedChart></ResponsiveContainer></div>;
}

function SavingsChart({ report }: { report: BalanceOfYearsReport }) {
  const data = report.years.map((item) => ({ year: String(item.year), Savings: item.savings }));
  return <div className="h-80 min-w-0"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data} margin={{ top: 42, right: 8, bottom: 8, left: 0 }}><defs><linearGradient id="annual-savings-gradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#a3e635" stopOpacity={0.5} /><stop offset="100%" stopColor="#a3e635" stopOpacity={0.03} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="year" tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={74} /><Tooltip formatter={(value) => formatSignedCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Area type="monotone" dataKey="Savings" stroke="#a3e635" strokeWidth={3} fill="url(#annual-savings-gradient)" dot={{ r: 4, fill: "#a3e635" }} activeDot={{ r: 6 }}><LabelList dataKey="Savings" position="top" formatter={formatChartTotal} fill="#f8fafc" fontSize={12} fontWeight={800} /></Area></AreaChart></ResponsiveContainer></div>;
}

function ExpensesChart({ report }: { report: BalanceOfYearsReport }) {
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const visibleCategories = selectedCategories.length ? selectedCategories : report.categories;
  const data = report.years.map((item) => ({ year: String(item.year), ...item.expensesByCategory, "Total expenses": visibleCategories.reduce((total, category) => total + (item.expensesByCategory[category] ?? 0), 0) }));
  const toggleCategory = (category: string) => setSelectedCategories((current) => current.includes(category) ? current.filter((item) => item !== category) : [...current, category]);
  return <div className="min-w-0"><div className="h-[25rem]"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data} margin={{ top: 38, right: 8, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="year" tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={74} /><Tooltip formatter={(value) => formatCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} />{visibleCategories.map((category, index) => <Bar key={category} dataKey={category} stackId="expenses" fill={categoryColors[report.categories.indexOf(category) % categoryColors.length]}>{index === visibleCategories.length - 1 && <LabelList dataKey="Total expenses" position="top" formatter={formatChartTotal} fill="#f8fafc" fontSize={13} fontWeight={800} />}</Bar>)}</ComposedChart></ResponsiveContainer></div><div className="mt-4 border-t border-slate-800 pt-4"><p className="mb-3 text-xs text-slate-500">Click a category to isolate it. Click more categories to compare them; clearing the last selection restores all categories.</p><div className="flex flex-wrap gap-x-4 gap-y-2">{report.categories.map((category, index) => { const isVisible = !selectedCategories.length || selectedCategories.includes(category); return <button key={category} type="button" aria-pressed={isVisible} onClick={() => toggleCategory(category)} className={`inline-flex items-center gap-2 text-xs font-bold transition ${isVisible ? "text-slate-200" : "text-slate-600 line-through"}`}><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: categoryColors[index % categoryColors.length] }} />{category}</button>; })}</div></div></div>;
}

function AuditTable({ report }: { report: BalanceOfYearsReport }) {
  return <div className="overflow-x-auto"><table className="min-w-[78rem] w-full text-left text-sm"><thead className="border-b border-slate-700/70 text-xs uppercase tracking-wide text-slate-500"><tr><th className="pb-3">Year</th><th className="pb-3 text-right">Income</th><th className="pb-3 text-right">Growth</th><th className="pb-3 text-right">Savings</th><th className="pb-3 text-right">Expenses</th>{report.categories.map((category) => <th key={category} className="pb-3 text-right">{category}</th>)}<th className="pb-3 text-right">Savings source</th><th className="pb-3 text-right">Income/expenses source</th></tr></thead><tbody>{report.years.map((item) => <tr key={item.year} className="border-b border-slate-800/90 last:border-0"><td className="py-3 font-semibold text-slate-200">{item.year}</td><td className={`py-3 text-right font-bold ${moneyTone(item.income, "text-sky-200")}`}>{formatCurrency(item.income)}</td><td className={`py-3 text-right ${item.incomeGrowthPercent !== null && item.incomeGrowthPercent < 0 ? "text-rose-200" : "text-slate-300"}`}>{percent(item.incomeGrowthPercent)}</td><td className={`py-3 text-right font-bold ${moneyTone(item.savings, "text-lime-200")}`}>{formatSignedCurrency(item.savings)}</td><td className={`py-3 text-right font-bold ${moneyTone(item.expenseTotal, "text-rose-200")}`}>{formatCurrency(item.expenseTotal)}</td>{report.categories.map((category) => { const value = item.expensesByCategory[category] ?? 0; return <td key={category} className={`py-3 text-right ${moneyTone(value, "text-slate-300")}`}>{formatCurrency(value)}</td>; })}<td className="py-3 text-right text-xs font-bold text-slate-400">{item.savingsSource === "registered_contributions" ? "TFSA/RRSP net" : "Legacy budget"}</td><td className="py-3 text-right text-xs font-bold text-slate-400">{item.incomeSource === "ledger" || item.expensesSource === "ledger" ? "Ledger" : item.incomeSource === "historical_import" || item.expensesSource === "historical_import" ? "Historical import" : "Excel history"}</td></tr>)}</tbody></table></div>;
}

export function BalanceOfYearsReportPage() {
  const [report, setReport] = useState<BalanceOfYearsReport | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void reportsGateway.getBalanceOfYears().then((data) => { setReport(data); setError(""); }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load Balance of Years report."));
  }, []);

  const latest = report?.years.at(-1);
  const averageSavings = report && report.years.length ? report.years.reduce((total, item) => total + item.savings, 0) / report.years.length : 0;
  return <AppShell title="Balance of years" description="Annual income, savings and core expense history based on the Excel report you use today.">
    <div className="space-y-6">
      {!report ? <div className="panel grid min-h-72 place-items-center rounded-2xl text-slate-400"><LoaderCircle size={22} className="animate-spin" /></div> : <>
        <SectionCard eyebrow="Report definition" title="What this report measures"><div className="grid gap-4 md:grid-cols-3 text-sm leading-6"><div><p className="font-bold text-slate-200">Objective</p><p className="text-slate-400">Compare income, savings and the same core categories from Excel&apos;s Balance of Years.</p></div><div><p className="font-bold text-slate-200">Historical source</p><p className="text-slate-400">2014–{report.historyThroughYear}: imported once from Grafic-data, with its source preserved.</p></div><div><p className="font-bold text-slate-200">Savings source</p><p className="text-slate-400">When TFSA/RRSP movements exist, Savings is their deposits less withdrawals. Older years remain clearly marked as Legacy budget.</p></div></div></SectionCard>
        {latest && <div className="grid gap-4 md:grid-cols-3"><Metric label={`${latest.year} income`} value={formatCurrency(latest.income)} icon="income" tone={moneyTone(latest.income, "text-sky-200")} /><Metric label={`${latest.year} savings`} value={formatSignedCurrency(latest.savings)} icon="savings" tone={moneyTone(latest.savings, "text-lime-200")} /><Metric label="Average annual savings" value={formatSignedCurrency(averageSavings)} icon="expenses" tone={moneyTone(averageSavings, "text-amber-200")} /></div>}
        <SectionCard eyebrow="Annual income" title="Income, yearly growth and average growth"><IncomeChart report={report} /></SectionCard>
        <SectionCard eyebrow="Annual savings" title="Net registered contributions when available"><SavingsChart report={report} /></SectionCard>
        <SectionCard eyebrow="Expenses by category" title="Yearly spending composition"><ExpensesChart report={report} /></SectionCard>
        <SectionCard eyebrow="Auditable values" title="Income, savings and expense categories by year"><AuditTable report={report} /></SectionCard>
      </>}
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    </div>
  </AppShell>;
}
