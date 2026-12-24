"use client";

import { useEffect, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, LabelList, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CircleDollarSign, LoaderCircle, TrendingUp, WalletCards } from "lucide-react";
import type { CashFlowReport, IncomeAnalyticReport, IncomeHistoryReport } from "@financial/contracts";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/ui/section-card";
import { formatCurrency, formatSignedCurrency, moneyTone } from "@/lib/currency";
import { reportsGateway } from "@/features/reports/services/http-reports-gateway";

const colors = ["#7dd3fc", "#a3e635", "#c084fc", "#fbbf24", "#fb7185", "#94a3b8"];
const historyColors = ["#94a3b8", "#c084fc", "#fbbf24", "#fb7185", "#7dd3fc", "#a3e635"];

function currentYear() {
  return new Date().getFullYear();
}

function displayMonth(value: string) {
  const [year, month] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-CA", { month: "short" }).format(new Date(year, month - 1, 1));
}

function formatChartTotal(value: unknown) {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    maximumFractionDigits: 0,
  }).format(Number(value));
}

function Metric({ label, value, icon, tone = "text-slate-50" }: { label: string; value: string; icon: "total" | "salary" | "extra"; tone?: string }) {
  const Icon = icon === "total" ? CircleDollarSign : icon === "salary" ? WalletCards : TrendingUp;
  return <div className="panel rounded-2xl p-5"><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500"><Icon size={15} className="text-sky-300" /> {label}</p><strong className={`mt-3 block text-2xl ${tone}`}>{value}</strong></div>;
}

function IncomeChart({ report }: { report: IncomeAnalyticReport }) {
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const visibleCategories = selectedCategories.length ? report.categories.filter((category) => selectedCategories.includes(category)) : report.categories;
  const data = report.months.map((month) => ({ month: displayMonth(month.month), "Total income": month.total, ...month.byCategory }));
  return <div className="min-w-0"><div className="h-[26rem]"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data} margin={{ top: 42, right: 8, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="month" tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={68} /><Tooltip formatter={(value) => formatCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} />{visibleCategories.map((category) => <Bar key={category} dataKey={category} stackId="income" fill={colors[report.categories.indexOf(category) % colors.length]} />)}<Line type="monotone" dataKey="Total income" stroke="#f8fafc" strokeWidth={3} dot={{ r: 3 }}><LabelList dataKey="Total income" position="top" formatter={formatChartTotal} fill="#f8fafc" fontSize={14} fontWeight={800} /></Line></ComposedChart></ResponsiveContainer></div><div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-800 pt-4">{report.categories.map((category, index) => { const active = !selectedCategories.length || selectedCategories.includes(category); return <button key={category} type="button" aria-pressed={active} onClick={() => setSelectedCategories((current) => current.includes(category) ? current.filter((item) => item !== category) : [...current, category])} className={`inline-flex items-center gap-2 text-xs font-bold ${active ? "text-slate-100" : "text-slate-600 line-through"}`}><span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: colors[index % colors.length] }} />{category}</button>; })}</div></div>;
}

function MonthlyComparisonChart({ report }: { report: CashFlowReport }) {
  const data = report.months.map((month) => ({ month: displayMonth(month.month), Income: month.income, Expenses: month.expenses, "Net result": month.net }));
  return <div className="h-96 min-w-0"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data} margin={{ top: 42, right: 8, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="month" tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={68} /><Tooltip formatter={(value) => formatSignedCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Legend /><Bar dataKey="Income" fill="#d9f99d" radius={[5, 5, 0, 0]}><LabelList dataKey="Income" position="top" formatter={formatChartTotal} fill="#d9f99d" fontSize={12} fontWeight={800} /></Bar><Bar dataKey="Expenses" fill="#84cc16" radius={[5, 5, 0, 0]}><LabelList dataKey="Expenses" position="top" formatter={formatChartTotal} fill="#bef264" fontSize={12} fontWeight={800} /></Bar><Line type="monotone" dataKey="Net result" stroke="#a3e635" strokeWidth={3} dot={{ r: 3 }} /></ComposedChart></ResponsiveContainer></div>;
}

function IncomeHistoryChart({ report, selectedYears }: { report: IncomeHistoryReport; selectedYears: number[] }) {
  const activeYears = report.years.filter((item) => selectedYears.includes(item.year));
  const data = Array.from({ length: 12 }, (_, index) => ({ month: displayMonth(`2000-${String(index + 1).padStart(2, "0")}`), ...Object.fromEntries(activeYears.map((item) => [String(item.year), item.months[index]])) }));
  return <div className="h-96 min-w-0"><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="month" tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={68} /><Tooltip formatter={(value) => formatCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Legend />{activeYears.map((item, index) => <Line key={item.year} type="monotone" dataKey={String(item.year)} stroke={historyColors[index % historyColors.length]} strokeWidth={3} dot={{ r: 3 }} activeDot={{ r: 5 }} />)}</LineChart></ResponsiveContainer></div>;
}

function IncomeTable({ report }: { report: IncomeAnalyticReport }) {
  const categoryTotal = (category: string) => report.months.reduce((total, month) => total + (month.byCategory[category] ?? 0), 0);
  return <div className="overflow-x-auto"><table className="min-w-[48rem] w-full text-left text-sm"><thead className="border-b border-slate-700/70 text-xs uppercase tracking-wide text-slate-500"><tr><th className="pb-3">Month</th>{report.categories.map((category) => <th key={category} className="pb-3 text-right">{category}</th>)}<th className="pb-3 text-right">Total income</th></tr></thead><tbody>{report.months.map((month) => <tr key={month.month} className="border-b border-slate-800/90 last:border-0"><td className="py-3 font-semibold text-slate-200">{displayMonth(month.month)}</td>{report.categories.map((category) => { const value = month.byCategory[category] ?? 0; return <td key={category} className={`py-3 text-right ${moneyTone(value, "text-slate-300")}`}>{formatCurrency(value)}</td>; })}<td className={`py-3 text-right font-bold ${moneyTone(month.total, "text-lime-200")}`}>{formatCurrency(month.total)}</td></tr>)}</tbody><tfoot className="border-t-2 border-sky-300/35 bg-sky-300/5"><tr><td className="py-4 font-black text-slate-100">Total year</td>{report.categories.map((category) => { const value = categoryTotal(category); return <td key={category} className={`py-4 text-right font-black ${moneyTone(value, "text-slate-200")}`}>{formatCurrency(value)}</td>; })}<td className={`py-4 text-right font-black ${moneyTone(report.total, "text-lime-200")}`}>{formatCurrency(report.total)}</td></tr></tfoot></table></div>;
}

export function IncomeAnalyticReportPage() {
  const [year, setYear] = useState(currentYear());
  const [report, setReport] = useState<IncomeAnalyticReport | null>(null);
  const [cashFlow, setCashFlow] = useState<CashFlowReport | null>(null);
  const [incomeHistory, setIncomeHistory] = useState<IncomeHistoryReport | null>(null);
  const [selectedHistoryYears, setSelectedHistoryYears] = useState<number[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    void Promise.all([
      reportsGateway.getIncomeAnalytic(year),
      reportsGateway.getCashFlow({ from: `${year}-01-01`, to: `${year}-12-31` }),
      reportsGateway.getIncomeHistory(),
    ]).then(([incomeData, cashFlowData, historyData]) => { setReport(incomeData); setCashFlow(cashFlowData); setIncomeHistory(historyData); setSelectedHistoryYears((current) => current.length ? current.filter((selected) => historyData.years.some((item) => item.year === selected)) : historyData.years.map((item) => item.year)); setError(""); }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load income analytic report."));
  }, [year]);

  return <AppShell title="Income analytic" description="Monthly salary and extra income analysis based on the active Income ledger.">
    <div className="space-y-6">
      <SectionCard eyebrow="Report year" title="Choose year"><div className="grid gap-3 sm:grid-cols-[minmax(0,18rem)_auto]"><label><span className="label">Year</span><input className="field" type="number" min="2000" max="2100" value={year} onChange={(event) => setYear(Number(event.target.value))} /></label><div className="flex items-end"><Button type="button" tone="secondary" onClick={() => setYear(currentYear())}>Current year</Button></div></div></SectionCard>
      {!report ? <div className="panel grid min-h-72 place-items-center rounded-2xl text-slate-400"><LoaderCircle size={22} className="animate-spin" /></div> : <>
        <SectionCard eyebrow="Report definition" title="What this report measures"><div className="grid gap-4 md:grid-cols-3 text-sm leading-6"><div><p className="font-bold text-slate-200">Objective</p><p className="text-slate-400">Show which income categories formed each month.</p></div><div><p className="font-bold text-slate-200">Included</p><p className="text-slate-400">Active Income ledger entries in {report.year}.</p></div><div><p className="font-bold text-slate-200">Excluded</p><p className="text-slate-400">Expenses, transfers and voided entries.</p></div></div></SectionCard>
        <div className="grid gap-4 md:grid-cols-3"><Metric label="Total income" value={formatCurrency(report.total)} icon="total" tone={moneyTone(report.total, "text-lime-200")} /><Metric label="Salary 1 + Salary 2" value={formatCurrency(report.salaryTotal)} icon="salary" tone={moneyTone(report.salaryTotal, "text-sky-200")} /><Metric label="Bonus, extra and other" value={formatCurrency(report.extraTotal)} icon="extra" tone={moneyTone(report.extraTotal, "text-amber-200")} /></div>
        <SectionCard eyebrow="Monthly income" title="Income categories and total"><IncomeChart report={report} /></SectionCard>
        {incomeHistory && <SectionCard eyebrow="Income history" title="Compare monthly income across years"><div className="-mt-3 mb-5 flex flex-wrap items-center justify-between gap-3"><p className="max-w-2xl text-sm leading-6 text-slate-400">2022–2025 are imported from the Excel Income Chart. Years with active ledger income, including 2026 and future years, use the live ledger instead.</p><div className="flex flex-wrap gap-2">{incomeHistory.years.map((item) => <Button key={item.year} type="button" tone={selectedHistoryYears.includes(item.year) ? "primary" : "secondary"} onClick={() => setSelectedHistoryYears((current) => current.includes(item.year) ? current.filter((value) => value !== item.year) : [...current, item.year])}>{item.year}</Button>)}</div></div><IncomeHistoryChart report={incomeHistory} selectedYears={selectedHistoryYears} /></SectionCard>}
        {cashFlow && <SectionCard eyebrow="Monthly comparison" title="Income, expenses and net result"><p className="-mt-3 mb-5 text-sm leading-6 text-slate-400">Net result is Income minus active Expenses in the month. It is a performance measure, not the cash balance in your accounts.</p><MonthlyComparisonChart report={cashFlow} /></SectionCard>}
        <SectionCard eyebrow="Auditable values" title={`${report.year} income by month`}><IncomeTable report={report} /></SectionCard>
      </>}
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    </div>
  </AppShell>;
}
