"use client";

import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ComposedChart, LabelList, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, CalendarDays, CreditCard, LoaderCircle, ReceiptText } from "lucide-react";
import type { ExpenseReport, ExpenseReportRow, ExpenseTimelineReport, FormsCatalog } from "@financial/contracts";
import { AppShell } from "@/components/layout/app-shell";
import { ReportPeriodFields } from "@/components/reports/report-period-fields";
import { CategoryBreakdownRows } from "@/components/reports/category-breakdown-rows";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/ui/section-card";
import { SearchableListInput } from "@/components/ui/searchable-list-input";
import { formatCurrency, formatSignedCurrency } from "@/lib/currency";
import { formsCatalogGateway } from "@/features/catalog/services/http-forms-catalog-gateway";
import { reportsGateway } from "@/features/reports/services/http-reports-gateway";

function localIsoDate(value = new Date()) {
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function currentMonthStart() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`;
}

function currentMonthEnd() {
  const today = new Date();
  return localIsoDate(new Date(today.getFullYear(), today.getMonth() + 1, 0));
}

function currentYearStart() {
  return `${new Date().getFullYear()}-01-01`;
}

function currentYearEnd() {
  return `${new Date().getFullYear()}-12-31`;
}

function displayTimelineMonth(value: string) {
  const [year, month] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("en-CA", { month: "short" }).format(new Date(year, month - 1, 1));
}

function formatChartTotal(value: unknown) {
  return new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(Number(value));
}

function sourceLabel(value: string) {
  return value === "WS_VISA" ? "WS VISA" : value;
}

function SummaryCard({ icon, label, value, tone = "text-slate-50" }: {
  icon: "total" | "compare" | "count";
  label: string;
  value: string;
  tone?: string;
}) {
  const Icon = icon === "total" ? ReceiptText : icon === "compare" ? CalendarDays : BarChart3;
  return (
    <div className="panel rounded-2xl p-5">
      <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-400"><Icon size={17} className="text-sky-300" /> {label}</div>
      <strong className={`text-2xl ${tone}`}>{value}</strong>
    </div>
  );
}

function WhereMoneyGoesChart({ rows, total }: { rows: ExpenseReportRow[]; total: number }) {
  const data = rows.map((row) => ({ category: row.label, Amount: row.total, percentage: total === 0 ? 0 : (row.total / total) * 100 }));
  if (!data.length) return <p className="py-6 text-sm text-slate-400">No expense data in this period.</p>;
  return <div className="min-w-0" style={{ height: Math.max(320, data.length * 48) }}><ResponsiveContainer width="100%" height="100%"><BarChart data={data} layout="vertical" margin={{ top: 4, right: 28, bottom: 4, left: 20 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" horizontal={false} /><XAxis type="number" tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis type="category" dataKey="category" width={138} tick={{ fill: "#cbd5e1", fontSize: 12 }} /><Tooltip formatter={(value, _name, item) => [`${formatCurrency(Number(value))} · ${Number(item.payload.percentage).toFixed(1)}%`, "Expenses"]} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Bar dataKey="Amount" fill="#38bdf8" radius={[0, 5, 5, 0]} /></BarChart></ResponsiveContainer></div>;
}

function MonthlyExpensesChart({ report }: { report: ExpenseTimelineReport }) {
  const data = report.points.map((point, index) => ({ month: displayTimelineMonth(point.month), Amount: point.total, entries: point.count, change: index === 0 || report.points[index - 1].total === 0 ? null : ((point.total - report.points[index - 1].total) / report.points[index - 1].total) * 100 }));
  if (!data.length) return <p className="py-6 text-sm text-slate-400">No expenses match these filters.</p>;
  return <div className="h-96 min-w-0"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data} margin={{ top: 38, right: 12, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="month" tick={{ fill: "#94a3b8", fontSize: 12 }} /><YAxis yAxisId="money" tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={74} /><YAxis yAxisId="percent" orientation="right" tickFormatter={(value) => `${Number(value).toFixed(0)}%`} tick={{ fill: "#c084fc", fontSize: 12 }} width={54} /><Tooltip formatter={(value, name, item) => name === "Monthly change" ? [`${Number(value).toFixed(1)}%`, "Monthly change"] : [`${formatCurrency(Number(value))} · ${Number(item.payload.entries)} entries${item.payload.change === null ? "" : ` · ${Number(item.payload.change).toFixed(1)}% vs previous month`}`, "Expenses"]} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} /><Bar yAxisId="money" dataKey="Amount" fill="#a3e635" radius={[5, 5, 0, 0]}><LabelList dataKey="Amount" position="top" formatter={formatChartTotal} fill="#f8fafc" fontSize={13} fontWeight={800} /></Bar><Line yAxisId="percent" type="monotone" dataKey="change" name="Monthly change" stroke="#c084fc" strokeWidth={3} dot={{ r: 3 }} connectNulls /></ComposedChart></ResponsiveContainer></div>;
}

export function ExpensesReportPage() {
  const [from, setFrom] = useState(currentYearStart());
  const [to, setTo] = useState(currentYearEnd());
  const [report, setReport] = useState<ExpenseReport | null>(null);
  const [catalog, setCatalog] = useState<FormsCatalog | null>(null);
  const [timelineSubcategory, setTimelineSubcategory] = useState("");
  const [timeline, setTimeline] = useState<ExpenseTimelineReport | null>(null);
  const [timelineError, setTimelineError] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedSpendingCategories, setSelectedSpendingCategories] = useState<string[]>([]);
  const [personalizingSpending, setPersonalizingSpending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void reportsGateway.getExpenseReport({ from: from || undefined, to: to || undefined })
      .then((data) => {
        setReport(data);
        setSelectedSpendingCategories((current) => {
          const available = data.categories.map((row) => row.label);
          const retained = current.filter((label) => available.includes(label));
          return retained.length ? retained : available;
        });
        setError("");
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load report."));
  }, [from, to]);

  useEffect(() => {
    void formsCatalogGateway.getFormsCatalog().then(setCatalog).catch((reason: unknown) => {
      setTimelineError(reason instanceof Error ? reason.message : "Could not load expense filters.");
    });
  }, []);

  useEffect(() => {
    if (!from || !to) return;
    void reportsGateway.getExpenseTimeline({ from, to, categories: selectedSpendingCategories, subcategory: timelineSubcategory || undefined })
      .then((data) => { setTimeline(data); setTimelineError(""); })
      .catch((reason: unknown) => setTimelineError(reason instanceof Error ? reason.message : "Could not load monthly expenses."));
  }, [from, to, selectedSpendingCategories, timelineSubcategory]);

  const selectedSubcategories = useMemo(
    () => report?.subcategories.filter((row) => row.category === selectedCategory) ?? [],
    [report, selectedCategory],
  );
  const timelineSubcategoryOptions = useMemo(
    () => (catalog?.expenseCategories ?? []).filter((item) => !selectedSpendingCategories.length || selectedSpendingCategories.includes(item.categoryValue)),
    [catalog, selectedSpendingCategories],
  );
  const comparison = report?.previousTotal === null || report?.previousTotal === undefined
    ? null
    : report.total - report.previousTotal;
  const moneyGoingRows = useMemo(() => {
    if (!report) return [];
    if (timelineSubcategory) {
      const row = report.subcategories.find((item) => item.label === timelineSubcategory && selectedSpendingCategories.includes(item.category));
      return row ? [{ ...row, label: `${row.category} · ${row.label}` }] : [];
    }
    return report.categories.filter((row) => selectedSpendingCategories.includes(row.label));
  }, [report, selectedSpendingCategories, timelineSubcategory]);
  const moneyGoingTotal = moneyGoingRows.reduce((total, row) => total + row.total, 0);
  function toggleSpendingCategory(category: string) {
    setSelectedSpendingCategories((current) => current.includes(category) ? current.filter((item) => item !== category) : [...current, category]);
  }

  return (
    <AppShell title="Expenses report" description="Expense overview by category, subcategory and payment source. Only active ledger entries are included.">
      <div className="space-y-6">
        <SectionCard eyebrow="Expense filters" title="Choose period and categories">
          <ReportPeriodFields from={from} to={to} onFromChange={setFrom} onToChange={setTo} onCurrentMonth={() => { setFrom(currentMonthStart()); setTo(currentMonthEnd()); }} />
          {report && <><div className="mt-5 flex flex-wrap items-end justify-between gap-3 border-t border-slate-800 pt-5"><div><p className="text-sm font-bold text-slate-200">Categories shown in both charts</p><p className="mt-1 text-sm leading-6 text-slate-400">The period, selected categories and subcategory filter both Expenses by month and Where money goes.</p></div><div className="flex flex-wrap gap-2"><Button type="button" tone="secondary" onClick={() => { setSelectedSpendingCategories(report.categories.map((row) => row.label)); setTimelineSubcategory(""); setPersonalizingSpending(false); }}>All categories</Button><Button type="button" tone={personalizingSpending ? "primary" : "secondary"} onClick={() => setPersonalizingSpending((open) => !open)}>Personalize spending</Button></div></div><div className="mt-4 max-w-md"><span className="label">Subcategory</span><SearchableListInput options={timelineSubcategoryOptions} value={timelineSubcategory} onValueChange={(value) => { setTimelineSubcategory(value); const parent = (catalog?.expenseCategories ?? []).find((item) => item.value === value)?.categoryValue; if (parent && !selectedSpendingCategories.includes(parent)) setSelectedSpendingCategories((current) => [...current, parent]); }} ariaLabel="Expense subcategory filter" placeholder="All subcategories" /></div>{personalizingSpending && <fieldset className="mt-5 rounded-xl border border-sky-300/25 bg-sky-300/5 p-4"><legend className="px-2 text-sm font-black text-sky-100">Categories shown</legend><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{report.categories.map((category) => <label key={category.label} className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-800 bg-slate-950/35 px-3 py-2 text-sm text-slate-200"><input type="checkbox" className="h-4 w-4 accent-sky-300" checked={selectedSpendingCategories.includes(category.label)} onChange={() => toggleSpendingCategory(category.label)} /><span className="min-w-0 flex-1 font-semibold">{category.label}</span><span className="text-xs text-rose-200">{formatCurrency(category.total)}</span></label>)}</div></fieldset>}</>}
        </SectionCard>

        {!report ? <div className="panel grid min-h-72 place-items-center rounded-2xl text-slate-400"><LoaderCircle size={22} className="animate-spin" /></div> : <>
          <div className="grid gap-4 md:grid-cols-3">
            <SummaryCard icon="total" label="Expenses in period" value={formatCurrency(report.total)} tone="text-rose-200" />
            <SummaryCard icon="count" label="Active entries" value={String(report.count)} />
            <SummaryCard icon="compare" label="Compared with previous period" value={comparison === null ? "Choose dates" : formatSignedCurrency(comparison)} tone={comparison && comparison > 0 ? "text-rose-200" : "text-lime-200"} />
          </div>
          <SectionCard eyebrow="Monthly expenses" title="Expenses by month">
            {timeline ? <><div className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-slate-800 bg-slate-950/35 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Expenses shown</p><strong className="mt-2 block text-xl text-rose-200">{formatCurrency(timeline.total)}</strong></div><div className="rounded-xl border border-slate-800 bg-slate-950/35 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Entries shown</p><strong className="mt-2 block text-xl text-slate-100">{timeline.count}</strong></div></div><div className="mt-5"><MonthlyExpensesChart report={timeline} /></div></> : <div className="grid min-h-72 place-items-center text-slate-400"><LoaderCircle size={20} className="animate-spin" /></div>}
            {timelineError && <p role="alert" className="mt-3 text-sm text-rose-300">{timelineError}</p>}
          </SectionCard>
          <SectionCard eyebrow="Where money goes" title="Selected expense categories">
            <p className="mb-5 max-w-2xl text-sm leading-6 text-slate-400">Uses the same shared filters above.</p>
            <div className="mb-5 grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-slate-800 bg-slate-950/35 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Shown expenses</p><strong className="mt-2 block text-xl text-rose-200">{formatCurrency(moneyGoingTotal)}</strong></div><div className="rounded-xl border border-slate-800 bg-slate-950/35 p-4"><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Categories shown</p><strong className="mt-2 block text-xl text-slate-100">{moneyGoingRows.length}</strong></div></div>
            <WhereMoneyGoesChart rows={moneyGoingRows} total={moneyGoingTotal} />
          </SectionCard>
          <div className="grid gap-6 xl:grid-cols-2">
            <SectionCard eyebrow="Category breakdown" title="Click a category for details"><CategoryBreakdownRows rows={report.categories} total={report.total} selected={selectedCategory} onSelect={setSelectedCategory} /></SectionCard>
            <SectionCard eyebrow="Category detail" title={selectedCategory ? `${selectedCategory} subcategories` : "Choose a category"}>
              {selectedCategory ? <CategoryBreakdownRows rows={selectedSubcategories} total={report.categories.find((row) => row.label === selectedCategory)?.total ?? 0} selected={null} onSelect={() => undefined} /> : <p className="py-6 text-sm text-slate-400">Select a category to inspect its subcategories.</p>}
            </SectionCard>
          </div>
          <SectionCard eyebrow="Payment sources" title="Where expenses were paid">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {report.sources.length ? report.sources.map((source) => <div key={source.label} className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/35 p-4"><span className="inline-flex items-center gap-2 font-semibold text-slate-200"><CreditCard size={16} className="text-sky-300" /> {sourceLabel(source.label)}</span><span className="font-bold text-rose-200">{formatCurrency(source.total)}</span></div>) : <p className="py-6 text-sm text-slate-400">No sources in this period.</p>}
            </div>
          </SectionCard>
        </>}
        {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
      </div>
    </AppShell>
  );
}
