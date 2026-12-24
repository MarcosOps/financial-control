"use client";

import { useEffect, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, LabelList, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { LoaderCircle, TrendingDown, TrendingUp, WalletCards } from "lucide-react";
import type { CashFlowMonth, CashFlowReport } from "@financial/contracts";
import { AppShell } from "@/components/layout/app-shell";
import { ReportPeriodFields } from "@/components/reports/report-period-fields";
import { SectionCard } from "@/components/ui/section-card";
import { formatCurrency, formatSignedCurrency, moneyTone } from "@/lib/currency";
import { reportsGateway } from "@/features/reports/services/http-reports-gateway";

function localIsoDate(value: Date) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function currentYearStart() {
  return `${new Date().getFullYear()}-01-01`;
}

function currentMonthEnd() {
  const today = new Date();
  return localIsoDate(new Date(today.getFullYear(), today.getMonth() + 1, 0));
}

function isIsoDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function displayMonth(value: string) {
  const [year, month] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-CA", { month: "short", year: "numeric" }).format(new Date(year, month - 1, 1));
}

function rate(value: number | null) {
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

function SummaryCard({ label, value, icon, tone = "text-slate-50" }: { label: string; value: string; icon: "income" | "expense" | "net" | "rate"; tone?: string }) {
  const Icon = icon === "income" ? TrendingUp : icon === "expense" ? TrendingDown : WalletCards;
  return <div className="panel rounded-2xl p-5"><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500"><Icon size={15} className="text-sky-300" /> {label}</p><strong className={`mt-3 block text-2xl ${tone}`}>{value}</strong></div>;
}

function CashFlowChart({ months }: { months: CashFlowMonth[] }) {
  const data = months.map((month, index) => {
    const accumulatedNet = months.slice(0, index + 1).reduce((total, item) => total + item.net, 0);
    return { month: displayMonth(month.month), Income: month.income, Expenses: month.expenses, Net: month.net, "Accumulated net": accumulatedNet };
  });
  return <div className="h-96 min-w-0"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data} margin={{ top: 42, right: 8, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="month" tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis yAxisId="monthly" tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={68} /><YAxis yAxisId="accumulated" orientation="right" tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#a3e635", fontSize: 12 }} width={68} /><Tooltip formatter={(value) => formatCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Legend /><Bar yAxisId="monthly" dataKey="Income" fill="#d9f99d" radius={[5, 5, 0, 0]}><LabelList dataKey="Income" position="top" formatter={formatChartTotal} fill="#d9f99d" fontSize={12} fontWeight={800} /></Bar><Bar yAxisId="monthly" dataKey="Expenses" fill="#84cc16" radius={[5, 5, 0, 0]}><LabelList dataKey="Expenses" position="top" formatter={formatChartTotal} fill="#bef264" fontSize={12} fontWeight={800} /></Bar><Line yAxisId="monthly" type="monotone" dataKey="Net" stroke="#bef264" strokeWidth={3} dot={{ r: 3 }} /><Line yAxisId="accumulated" type="monotone" dataKey="Accumulated net" stroke="#c084fc" strokeWidth={3} dot={{ r: 3 }} /></ComposedChart></ResponsiveContainer></div>;
}

function CashFlowTable({ report }: { report: CashFlowReport }) {
  return <div className="overflow-x-auto"><table className="min-w-[52rem] w-full text-left text-sm"><thead className="border-b border-slate-700/70 text-xs uppercase tracking-wide text-slate-500"><tr><th className="pb-3">Month</th><th className="pb-3 text-right">Income</th><th className="pb-3 text-right">Expenses</th><th className="pb-3 text-right">Net result</th><th className="pb-3 text-right">Savings rate</th><th className="pb-3 text-right">Entries</th></tr></thead><tbody>{report.months.map((month) => <tr key={month.month} className="border-b border-slate-800/90 last:border-0"><td className="py-3 font-semibold text-slate-200">{displayMonth(month.month)}</td><td className={`py-3 text-right font-bold ${moneyTone(month.income, "text-lime-200")}`}>{formatCurrency(month.income)}</td><td className={`py-3 text-right font-bold ${moneyTone(month.expenses, "text-rose-200")}`}>{formatCurrency(month.expenses)}</td><td className={`py-3 text-right font-bold ${moneyTone(month.net, "text-lime-200")}`}>{formatSignedCurrency(month.net)}</td><td className={`py-3 text-right ${month.savingsRate !== null && month.savingsRate < 0 ? "text-rose-200" : "text-slate-300"}`}>{rate(month.savingsRate)}</td><td className="py-3 text-right text-slate-400">{month.incomeCount} / {month.expenseCount}</td></tr>)}</tbody><tfoot className="border-t-2 border-sky-300/35 bg-sky-300/5"><tr><td className="py-4 font-black text-slate-100">Total period</td><td className={`py-4 text-right font-black ${moneyTone(report.income, "text-lime-200")}`}>{formatCurrency(report.income)}</td><td className={`py-4 text-right font-black ${moneyTone(report.expenses, "text-rose-200")}`}>{formatCurrency(report.expenses)}</td><td className={`py-4 text-right font-black ${moneyTone(report.net, "text-lime-200")}`}>{formatSignedCurrency(report.net)}</td><td className={`py-4 text-right font-black ${report.savingsRate !== null && report.savingsRate < 0 ? "text-rose-200" : "text-sky-200"}`}>{rate(report.savingsRate)}</td><td className="py-4 text-right font-black text-slate-300">{report.incomeCount} / {report.expenseCount}</td></tr></tfoot></table></div>;
}

export function CashFlowReportPage() {
  const [from, setFrom] = useState(currentYearStart());
  const [to, setTo] = useState(currentMonthEnd());
  const [appliedPeriod, setAppliedPeriod] = useState(() => ({ from: currentYearStart(), to: currentMonthEnd() }));
  const [report, setReport] = useState<CashFlowReport | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void reportsGateway.getCashFlow(appliedPeriod).then((data) => {
      setReport(data);
      setError("");
    }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load cash flow report."));
  }, [appliedPeriod]);

  function applyPeriod() {
    if (!isIsoDate(from) || !isIsoDate(to) || from > to) {
      setError("Enter a complete valid period before applying it.");
      return;
    }
    setAppliedPeriod({ from, to });
  }

  function useCurrentYear() {
    const next = { from: currentYearStart(), to: currentMonthEnd() };
    setFrom(next.from);
    setTo(next.to);
    setAppliedPeriod(next);
  }

  return <AppShell title="Cash flow" description="Monthly income, expenses, net result and savings rate from active entries and approved historical imports.">
    <div className="space-y-6">
      <SectionCard eyebrow="Report period" title="Choose period"><ReportPeriodFields from={from} to={to} onFromChange={setFrom} onToChange={setTo} onApply={applyPeriod} applyDisabled={!isIsoDate(from) || !isIsoDate(to) || from > to} onCurrentMonth={useCurrentYear} quickPeriodLabel="Current year" /></SectionCard>
      {!report ? <div className="panel grid min-h-72 place-items-center rounded-2xl text-slate-400"><LoaderCircle size={22} className="animate-spin" /></div> : <>
        <SectionCard eyebrow="Report definition" title="What this report measures"><div className="grid gap-4 md:grid-cols-3 text-sm leading-6"><div><p className="font-bold text-slate-200">Objective</p><p className="text-slate-400">Show cash generated or spent each month.</p></div><div><p className="font-bold text-slate-200">Included</p><p className="text-slate-400">Active entries plus approved historical imports.</p></div><div><p className="font-bold text-slate-200">Excluded</p><p className="text-slate-400">Transfers, card payments and voided entries.</p></div></div></SectionCard>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"><SummaryCard label="Income" value={formatCurrency(report.income)} icon="income" tone={moneyTone(report.income, "text-lime-200")} /><SummaryCard label="Expenses" value={formatCurrency(report.expenses)} icon="expense" tone={moneyTone(report.expenses, "text-rose-200")} /><SummaryCard label="Net result" value={formatSignedCurrency(report.net)} icon="net" tone={moneyTone(report.net, "text-lime-200")} /><SummaryCard label="Savings rate" value={rate(report.savingsRate)} icon="rate" tone={report.savingsRate !== null && report.savingsRate < 0 ? "text-rose-200" : "text-sky-200"} /></div>
        <SectionCard eyebrow="Monthly trend" title="Income, expenses, net result and accumulated net"><CashFlowChart months={report.months} /></SectionCard>
        <SectionCard eyebrow="Auditable values" title="Monthly cash flow"><CashFlowTable report={report} /></SectionCard>
      </>}
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    </div>
  </AppShell>;
}
