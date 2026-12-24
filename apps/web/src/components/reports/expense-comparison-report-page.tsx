"use client";

import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { LoaderCircle } from "lucide-react";
import type { ExpenseComparisonReport, ExpenseComparisonRow } from "@financial/contracts";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/ui/section-card";
import { SearchableListInput } from "@/components/ui/searchable-list-input";
import { formatCurrency, moneyTone } from "@/lib/currency";
import { reportsGateway } from "@/features/reports/services/http-reports-gateway";

const chartColors = ["#7dd3fc", "#a3e635", "#c084fc", "#fbbf24", "#fb7185", "#94a3b8", "#2dd4bf", "#fb923c"];
const firstComparisonYear = 2014;

type YearReport = { year: number; report: ExpenseComparisonReport };
type MultiYearRow = { label: string; totals: Record<number, number>; counts: Record<number, number> };

function currentYear() {
  return new Date().getFullYear();
}

function formatChartTotal(value: unknown) {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(Number(value));
}

function rowsFromReports(reports: YearReport[], selectRows: (report: ExpenseComparisonReport) => ExpenseComparisonRow[]) {
  const labels = new Set(reports.flatMap(({ report }) => selectRows(report).map((row) => row.label)));
  return [...labels].map((label) => {
    const totals: Record<number, number> = {};
    const counts: Record<number, number> = {};
    for (const { year, report } of reports) {
      const row = selectRows(report).find((item) => item.label === label);
      totals[year] = row?.currentTotal ?? 0;
      counts[year] = row?.currentCount ?? 0;
    }
    return { label, totals, counts };
  }).sort((left, right) => Math.max(...Object.values(right.totals)) - Math.max(...Object.values(left.totals)) || left.label.localeCompare(right.label));
}

function ComparisonChart({ rows, years }: { rows: MultiYearRow[]; years: number[] }) {
  const data = rows.map((row) => ({ name: row.label, ...Object.fromEntries(years.map((year) => [String(year), row.totals[year] ?? 0])) }));
  if (!data.length) return <p className="grid min-h-72 place-items-center text-sm text-slate-400">Select at least one year with expense data.</p>;
  return (
    <div className="h-[28rem] min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 42, right: 8, bottom: 20, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 12 }} interval={0} angle={-25} textAnchor="end" height={72} />
          <YAxis tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={68} />
          <Tooltip formatter={(value) => formatCurrency(Number(value))} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} />
          <Legend />
          {years.map((year, index) => <Bar key={year} dataKey={String(year)} fill={chartColors[index % chartColors.length]} radius={[5, 5, 0, 0]}><LabelList dataKey={String(year)} position="top" formatter={formatChartTotal} fill="#f8fafc" fontSize={13} fontWeight={800} /></Bar>)}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function ComparisonTable({ rows, years, selected, onSelect }: { rows: MultiYearRow[]; years: number[]; selected?: string | null; onSelect?: (label: string) => void }) {
  if (!rows.length) return <p className="py-6 text-sm text-slate-400">No expense data in the selected years.</p>;
  return <div className="overflow-x-auto"><table className="min-w-[48rem] w-full text-left text-sm"><thead className="border-b border-slate-700/70 text-xs uppercase tracking-wide text-slate-500"><tr><th className="pb-3">Category</th>{years.map((year) => <th key={year} className="pb-3 text-right">{year}</th>)}<th className="pb-3 text-right">Entries</th></tr></thead><tbody>{rows.map((row) => <tr key={row.label} className={`border-b border-slate-800/90 last:border-0 ${selected === row.label ? "bg-sky-300/5" : ""}`}><td className="py-3 pr-5">{onSelect ? <button type="button" className="font-bold text-sky-200 hover:text-sky-100" onClick={() => onSelect(row.label)}>{row.label}</button> : <span className="font-semibold text-slate-200">{row.label}</span>}</td>{years.map((year) => <td key={year} className={`py-3 text-right font-bold ${moneyTone(row.totals[year] ?? 0, "text-slate-100")}`}>{formatCurrency(row.totals[year] ?? 0)}</td>)}<td className="py-3 text-right text-slate-400">{years.map((year) => row.counts[year] ?? 0).join(" / ")}</td></tr>)}</tbody></table></div>;
}

export function ExpenseComparisonReportPage() {
  const [selectedYears, setSelectedYears] = useState<number[]>([currentYear()]);
  const [reports, setReports] = useState<YearReport[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadReports() {
      try {
        const data = await Promise.all(selectedYears.map(async (year) => ({
          year,
          report: await reportsGateway.getExpenseComparison({ from: `${year}-01-01`, to: `${year}-12-31` }),
        })));
        if (cancelled) return;
        const nextReports = data.sort((left, right) => right.year - left.year);
        setReports(nextReports);
        setCategoryFilter((current) => current && !nextReports.some(({ report }) => report.categories.some((row) => row.label === current)) ? "" : current);
        setError("");
      } catch (reason) {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Could not load comparison report.");
      }
    }

    void loadReports();
    return () => { cancelled = true; };
  }, [selectedYears]);

  const availableYears = useMemo(
    () => Array.from({ length: currentYear() - firstComparisonYear + 1 }, (_, index) => currentYear() - index),
    [],
  );
  const years = useMemo(() => reports.map((item) => item.year), [reports]);
  const categories = useMemo(() => rowsFromReports(reports, (report) => report.categories), [reports]);
  const visibleCategories = useMemo(() => categoryFilter ? categories.filter((row) => row.label === categoryFilter) : categories, [categories, categoryFilter]);
  const categoryDetail = useMemo(() => rowsFromReports(reports, (report) => report.subcategories.filter((row) => row.category === selectedCategory)), [reports, selectedCategory]);
  const toggleYear = (year: number) => {
    setSelectedCategory(null);
    setSelectedYears((current) => current.includes(year) ? current.filter((value) => value !== year) : [...current, year].sort((left, right) => right - left));
  };

  return <AppShell title="Comparison report" description="Compare annual expense totals by category and subcategory.">
    <div className="space-y-6">
      <SectionCard eyebrow="Comparison filters" title="Choose years and category"><div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]"><div><span className="label">Years</span><div className="flex flex-wrap gap-2">{availableYears.map((year) => <Button key={year} type="button" tone={selectedYears.includes(year) ? "primary" : "secondary"} onClick={() => toggleYear(year)}>{year}</Button>)}</div></div><label><span className="label">Category</span><SearchableListInput options={[{ value: "", label: "All categories" }, ...categories.map((category) => ({ value: category.label, label: category.label }))]} value={categoryFilter} onValueChange={(value) => { setCategoryFilter(value); setSelectedCategory(null); }} ariaLabel="Comparison category" placeholder="All categories" /></label></div><p className="mt-4 text-sm leading-6 text-slate-400">The report starts with {currentYear()} selected. Add years to compare their annual totals side by side; each column is one full calendar year.</p></SectionCard>
      {!reports.length && selectedYears.length ? <div className="panel grid min-h-72 place-items-center rounded-2xl text-slate-400"><LoaderCircle size={22} className="animate-spin" /></div> : <>
        <SectionCard eyebrow="Report definition" title="What this report measures"><div className="grid gap-4 md:grid-cols-3 text-sm leading-6"><div><p className="font-bold text-slate-200">Objective</p><p className="text-slate-400">Compare annual spending by category.</p></div><div><p className="font-bold text-slate-200">Included</p><p className="text-slate-400">Active expense ledger entries from each selected calendar year.</p></div><div><p className="font-bold text-slate-200">Excluded</p><p className="text-slate-400">Income, transfers and voided entries.</p></div></div></SectionCard>
        <SectionCard eyebrow="Category comparison" title="Annual expenses by category"><ComparisonChart rows={visibleCategories} years={years} /></SectionCard>
        <SectionCard eyebrow="Auditable values" title="Compare categories"><ComparisonTable rows={visibleCategories} years={years} selected={selectedCategory} onSelect={setSelectedCategory} /></SectionCard>
        {selectedCategory && <SectionCard eyebrow="Category detail" title={`${selectedCategory}: annual subcategory comparison`}><ComparisonChart rows={categoryDetail} years={years} /><div className="mt-6"><ComparisonTable rows={categoryDetail} years={years} /></div></SectionCard>}
      </>}
      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    </div>
  </AppShell>;
}
