"use client";

import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { LoaderCircle, Save } from "lucide-react";
import type { BudgetCategoryRow, BudgetReport } from "@financial/contracts";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { MonthFilterInput } from "@/components/ui/month-filter-input";
import { SectionCard } from "@/components/ui/section-card";
import { formatCurrency, formatSignedCurrency, moneyTone } from "@/lib/currency";
import { reportsGateway } from "@/features/reports/services/http-reports-gateway";

function currentMonth() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
}

function displayMonth(value: string) {
  const [year, month] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-CA", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
}

function percent(value: number | null) {
  return value === null ? "Not set" : `${value.toFixed(1)}%`;
}

function formatChartTotal(value: unknown) {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(Number(value));
}

function Metric({ label, value, tone = "text-slate-50" }: { label: string; value: string; tone?: string }) {
  return <div className="panel rounded-2xl p-5"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p><strong className={`mt-3 block text-2xl ${tone}`}>{value}</strong></div>;
}

function BudgetChart({ categories }: { categories: BudgetCategoryRow[] }) {
  const data = categories.filter((category) => category.target !== null || category.actual !== 0).map((category) => ({ name: category.category, Target: category.target ?? 0, Spent: category.actual }));
  if (!data.length) return <p className="grid min-h-72 place-items-center text-sm text-slate-400">Set a monthly target or add an expense to see the chart.</p>;
  return <div className="h-96 min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 42, right: 8, bottom: 26, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} interval={0} angle={-25} textAnchor="end" height={72} /><YAxis tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={68} /><Tooltip formatter={(value) => formatCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Legend /><Bar dataKey="Target" fill="#d9f99d" radius={[5, 5, 0, 0]}><LabelList dataKey="Target" position="top" formatter={formatChartTotal} fill="#d9f99d" fontSize={12} fontWeight={800} /></Bar><Bar dataKey="Spent" fill="#84cc16" radius={[5, 5, 0, 0]}><LabelList dataKey="Spent" position="top" formatter={formatChartTotal} fill="#bef264" fontSize={12} fontWeight={800} /></Bar></BarChart></ResponsiveContainer></div>;
}

function BudgetTargetInput({ row, saving, onSave }: { row: BudgetCategoryRow; saving: boolean; onSave: (category: string, amount: number) => Promise<void> }) {
  const [amount, setAmount] = useState(row.target ?? 0);
  return <div className="flex min-w-56 items-center justify-end gap-2"><CurrencyInput value={amount} onValueChange={setAmount} disabled={saving} ariaLabel={`${row.category} monthly target`} /><Button type="button" tone="secondary" className="min-h-9 px-3 py-1.5" disabled={saving} onClick={() => void onSave(row.category, amount)}><Save size={14} /> Save</Button></div>;
}

function BudgetTable({ report, savingCategory, onSave }: { report: BudgetReport; savingCategory: string | null; onSave: (category: string, amount: number) => Promise<void> }) {
  return <div className="overflow-x-auto"><table className="min-w-[67rem] w-full text-left text-sm"><thead className="border-b border-slate-700/70 text-xs uppercase tracking-wide text-slate-500"><tr><th className="pb-3">Category</th><th className="pb-3 text-right">Target</th><th className="pb-3 text-right">Spent</th><th className="pb-3 text-right">Remaining</th><th className="pb-3 text-right">Used</th><th className="pb-3 text-right">Entries</th><th className="pb-3 text-right">Annual monthly target</th></tr></thead><tbody>{report.categories.map((row) => { const over = row.remaining !== null && row.remaining < 0; return <tr key={row.category} className="border-b border-slate-800/90 last:border-0"><td className="py-3 font-bold text-slate-200">{row.category}</td><td className="py-3 text-right font-semibold text-sky-200">{row.target === null ? "Not set" : formatCurrency(row.target)}</td><td className="py-3 text-right font-bold text-rose-200">{formatCurrency(row.actual)}</td><td className={`py-3 text-right font-bold ${row.remaining === null ? "text-slate-500" : over ? "text-rose-200" : "text-lime-200"}`}>{row.remaining === null ? "—" : formatSignedCurrency(row.remaining)}</td><td className={`py-3 text-right font-bold ${row.usedPercent === null ? "text-slate-500" : row.usedPercent > 100 ? "text-rose-200" : "text-lime-200"}`}>{percent(row.usedPercent)}</td><td className="py-3 text-right text-slate-400">{row.count}</td><td className="py-2 text-right"><BudgetTargetInput key={`${report.month}:${row.category}:${row.target ?? "unset"}`} row={row} saving={savingCategory === row.category} onSave={onSave} /></td></tr>; })}</tbody><tfoot className="border-t-2 border-sky-300/35 bg-sky-300/5"><tr><td className="py-4 font-black text-slate-100">Configured targets</td><td className="py-4 text-right font-black text-sky-200">{formatCurrency(report.targetTotal)}</td><td className="py-4 text-right font-black text-rose-200">{formatCurrency(report.targetedActual)}</td><td className={`py-4 text-right font-black ${report.remainingTotal < 0 ? "text-rose-200" : "text-lime-200"}`}>{formatSignedCurrency(report.remainingTotal)}</td><td className="py-4 text-right text-slate-400">—</td><td className="py-4 text-right text-slate-400">—</td><td /></tr></tfoot></table></div>;
}

export function BudgetReportPage() {
  const [month, setMonth] = useState(currentMonth());
  const [report, setReport] = useState<BudgetReport | null>(null);
  const [savingCategory, setSavingCategory] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    void reportsGateway.getBudget(month).then((data) => {
      setReport(data);
      setError("");
      setMessage("");
    }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load budget report."));
  }, [month]);

  async function saveTarget(category: string, amount: number) {
    setSavingCategory(category);
    setError("");
    try {
      await reportsGateway.saveAnnualBudgetTarget({ year: Number(month.slice(0, 4)), category, amount });
      const updated = await reportsGateway.getBudget(month);
      setReport(updated);
      setMessage(amount === 0 ? `${category} annual target cleared for ${month.slice(0, 4)}.` : `${category} target saved for every month of ${month.slice(0, 4)}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save budget target.");
    } finally {
      setSavingCategory(null);
    }
  }

  return <AppShell title="Budget" description="Set monthly targets by parent category and compare them with active Expenses ledger entries.">
    <div className="space-y-6">
      <SectionCard eyebrow="Budget month" title="Choose month"><div className="grid gap-3 sm:grid-cols-[minmax(0,18rem)_auto]"><label><span className="label">Month</span><MonthFilterInput value={month} onChange={(event) => setMonth(event.target.value)} /></label><div className="flex items-end"><Button type="button" tone="secondary" onClick={() => setMonth(currentMonth())}>Current month</Button></div></div></SectionCard>
      {!report ? <div className="panel grid min-h-72 place-items-center rounded-2xl text-slate-400"><LoaderCircle size={22} className="animate-spin" /></div> : <>
        <SectionCard eyebrow="Report definition" title="What this budget measures"><div className="grid gap-4 md:grid-cols-3 text-sm leading-6"><div><p className="font-bold text-slate-200">Target level</p><p className="text-slate-400">One monthly target per parent category, applied across the selected year.</p></div><div><p className="font-bold text-slate-200">Actual spending</p><p className="text-slate-400">Active expense entries in {displayMonth(month)}.</p></div><div><p className="font-bold text-slate-200">Excluded</p><p className="text-slate-400">Income, transfers and voided entries.</p></div></div></SectionCard>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"><Metric label="Income this month" value={formatCurrency(report.income)} tone={moneyTone(report.income, "text-lime-200")} /><Metric label="Total expenses" value={formatCurrency(report.expenseTotal)} tone={moneyTone(report.expenseTotal, "text-rose-200")} /><Metric label="Net result" value={formatSignedCurrency(report.net)} tone={moneyTone(report.net, "text-lime-200")} /><Metric label="Planned" value={formatCurrency(report.targetTotal)} tone={moneyTone(report.targetTotal, "text-sky-200")} /><Metric label="Remaining" value={formatSignedCurrency(report.remainingTotal)} tone={moneyTone(report.remainingTotal, "text-lime-200")} /><Metric label="Unbudgeted spend" value={formatCurrency(report.unbudgetedActual)} tone={moneyTone(report.unbudgetedActual, "text-amber-200")} /></div>
        <SectionCard eyebrow="Budget vs actual" title="Category-parent monthly limits"><BudgetChart categories={report.categories} /></SectionCard>
        <SectionCard eyebrow="Auditable values" title={`${month.slice(0, 4)} annual monthly targets`}><p className="-mt-3 mb-4 text-sm text-slate-400">A saved value applies to every month of {month.slice(0, 4)}. Change it at any time; enter <strong>0.00</strong> to clear it.</p><BudgetTable report={report} savingCategory={savingCategory} onSave={saveTarget} /></SectionCard>
      </>}
      {message && <p className="text-sm text-lime-200">{message}</p>}{error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    </div>
  </AppShell>;
}
