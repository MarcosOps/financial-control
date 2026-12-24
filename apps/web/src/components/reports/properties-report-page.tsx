"use client";

import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, LabelList, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Building2, CalendarDays, Landmark, ReceiptText, Save } from "lucide-react";
import type { PropertiesReport, PropertyReportPeriodPoint } from "@financial/contracts";
import { AppShell } from "@/components/layout/app-shell";
import { ReportPeriodFields } from "@/components/reports/report-period-fields";
import { Button } from "@/components/ui/button";
import { DateFilterInput } from "@/components/ui/date-filter-input";
import { OptionalCurrencyInput } from "@/components/ui/optional-currency-input";
import { SectionCard } from "@/components/ui/section-card";
import { formatCurrency } from "@/lib/currency";
import { reportsGateway } from "@/features/reports/services/http-reports-gateway";

const colors = ["#a3e635", "#38bdf8", "#c084fc", "#fbbf24"];

function currentYearEnd() {
  return `${new Date().getFullYear()}-12-31`;
}

function todayAsIsoDate() {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
}

function chartAmount(value: unknown) {
  return new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 }).format(Number(value));
}

function annualPercent(value: number | null) {
  return value === null ? "Not available" : `${value >= 0 ? "+" : ""}${(value * 100).toFixed(2)}%`;
}

function labelMonth(period: string) {
  const [year, month] = period.split("-").map(Number);
  return new Intl.DateTimeFormat("en-CA", { month: "short", year: "2-digit" }).format(new Date(year, month - 1, 1));
}

function Summary({ icon, label, value, tone = "text-slate-50" }: { icon: "period" | "life" | "count" | "value"; label: string; value: string; tone?: string }) {
  const Icon = icon === "period" ? ReceiptText : icon === "life" ? Landmark : icon === "count" ? Building2 : CalendarDays;
  return <div className="panel rounded-2xl p-5"><div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-400"><Icon size={17} className="text-sky-300" /> {label}</div><strong className={`text-2xl ${tone}`}>{value}</strong></div>;
}

type CostView = "all" | "mortgage" | "expenses";

function costValues(point: PropertyReportPeriodPoint, costView: CostView) {
  if (costView === "mortgage") return { total: point.mortgage, values: point.mortgageValues };
  if (costView === "expenses") return { total: point.expenses, values: point.expenseValues };
  return { total: point.total, values: point.values };
}

function PropertyLegend({ properties, selected, onToggle }: { properties: PropertiesReport["properties"]; selected: string[]; onToggle: (name: string) => void }) {
  return <div className="mt-4 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs font-bold">
    {properties.map((property, index) => {
      const active = selected.includes(property.name);
      return <button key={property.code} type="button" onClick={() => onToggle(property.name)} className={`inline-flex items-center gap-2 transition ${active ? "text-slate-200" : "text-slate-600 line-through"}`} aria-pressed={active}>
        <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: active ? colors[index % colors.length] : "#475569" }} />
        {property.name}
      </button>;
    })}
  </div>;
}

function PropertyBars({ points, properties, monthly = false, costView, selected, onToggle }: { points: PropertyReportPeriodPoint[]; properties: PropertiesReport["properties"]; monthly?: boolean; costView: CostView; selected: string[]; onToggle: (name: string) => void }) {
  const data = points.map((point) => {
    const values = costValues(point, costView);
    const visibleTotal = selected.reduce((total, name) => total + (values.values[name] ?? 0), 0);
    return { label: monthly ? labelMonth(point.period) : point.period, Total: visibleTotal, ...values.values };
  });
  if (!data.length) return <p className="py-10 text-sm text-slate-400">No mapped property payments match this period.</p>;
  const visibleProperties = properties.filter((property) => selected.includes(property.name));
  return <><div className="h-96 min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 36, right: 12, bottom: 8, left: 0 }}><CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} /><XAxis dataKey="label" tick={{ fill: "#94a3b8", fontSize: 12 }} interval={monthly ? "preserveStartEnd" : 0} /><YAxis tickFormatter={(value) => `$${Number(value).toLocaleString("en-CA")}`} tick={{ fill: "#94a3b8", fontSize: 12 }} width={76} /><Tooltip formatter={(value, name) => [formatCurrency(Number(value)), String(name)]} labelStyle={{ color: "#e2e8f0" }} itemStyle={{ color: "#e2e8f0" }} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 12 }} /><Legend content={() => null} />{visibleProperties.map((property) => { const index = properties.findIndex((item) => item.code === property.code); return <Bar key={property.code} dataKey={property.name} stackId="paid" fill={colors[index % colors.length]} radius={index === visibleProperties.length - 1 ? [5, 5, 0, 0] : undefined} />; })}<Line type="monotone" dataKey="Total" stroke="transparent" strokeWidth={0} dot={false} activeDot={false} isAnimationActive={false}><LabelList dataKey="Total" position="top" offset={10} formatter={chartAmount} fill="#f8fafc" fontSize={13} fontWeight={800} /></Line></BarChart></ResponsiveContainer></div><PropertyLegend properties={properties} selected={selected} onToggle={onToggle} /></>;
}

export function PropertiesReportPage() {
  const [from, setFrom] = useState("2023-01-01");
  const [to, setTo] = useState(currentYearEnd());
  const [report, setReport] = useState<PropertiesReport | null>(null);
  const [costView, setCostView] = useState<CostView>("all");
  const [selectedProperties, setSelectedProperties] = useState<string[]>([]);
  const [valuationDate, setValuationDate] = useState(todayAsIsoDate());
  const [valuationDrafts, setValuationDrafts] = useState<Partial<Record<string, number>>>({});
  const [purchaseValueDrafts, setPurchaseValueDrafts] = useState<Partial<Record<string, number>>>({});
  const [savingProperty, setSavingProperty] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!from || !to) return;
    void reportsGateway.getPropertiesReport({ from, to })
      .then((data) => {
        setReport(data);
        setSelectedProperties(data.properties.map((property) => property.name));
        setValuationDrafts(Object.fromEntries(data.properties.filter((property) => property.reportedValue !== null).map((property) => [property.code, property.reportedValue as number])));
        setPurchaseValueDrafts(Object.fromEntries(data.properties.filter((property) => property.purchaseValue !== null).map((property) => [property.code, property.purchaseValue as number])));
        setError("");
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load properties."));
  }, [from, to]);

  const valuations = useMemo(() => report?.properties.filter((property) => property.reportedValue !== null).length ?? 0, [report]);
  const reportedValueTotal = report?.properties.reduce((total, property) => total + (property.reportedValue ?? 0), 0) ?? 0;
  const propertyEquityTotal = report?.properties.reduce((total, property) => total + (property.equity ?? 0), 0) ?? 0;
  const reportedValuesComplete = report !== null && valuations === report.properties.length;
  const purchaseValuesComplete = report !== null && report.properties.every((property) => property.purchaseValue !== null);
  const propertyPositionsComplete = report !== null && report.properties.every((property) => property.equity !== null);
  const purchaseValueTotal = report?.properties.reduce((total, property) => total + (property.purchaseValue ?? 0), 0) ?? 0;
  const totalMarketGain = reportedValueTotal - purchaseValueTotal;
  const totalCashResultIfSold = propertyEquityTotal - (report?.lifetimeCashPaid ?? 0);
  const costViewLabel = costView === "all" ? "All paid" : costView === "mortgage" ? "Mortgage only" : "Expenses only";
  function toggleProperty(name: string) {
    const all = report?.properties.map((property) => property.name) ?? [];
    setSelectedProperties((current) => {
      if (current.length === all.length) return [name];
      if (current.includes(name)) {
        const remaining = current.filter((item) => item !== name);
        return remaining.length ? remaining : all;
      }
      return [...current, name];
    });
  }
  async function savePosition(property: PropertiesReport["properties"][number]) {
    const value = valuationDrafts[property.code];
    const purchaseValue = purchaseValueDrafts[property.code];
    if (value === undefined || purchaseValue === undefined) return;
    setSavingProperty(property.code);
    setError("");
    setMessage("");
    try {
      await reportsGateway.savePropertyPosition({ propertyCode: property.code, date: valuationDate, value, purchaseValue });
      const updated = await reportsGateway.getPropertiesReport({ from, to });
      setReport(updated);
      setSelectedProperties(updated.properties.map((item) => item.name));
      setValuationDrafts(Object.fromEntries(updated.properties.filter((item) => item.reportedValue !== null).map((item) => [item.code, item.reportedValue as number])));
      setPurchaseValueDrafts(Object.fromEntries(updated.properties.filter((item) => item.purchaseValue !== null).map((item) => [item.code, item.purchaseValue as number])));
      setMessage(`${property.name} position saved for ${valuationDate}.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save property position.");
    } finally {
      setSavingProperty(null);
    }
  }
  return <AppShell title="Properties" description="Track payments, current market value, estimated debt, equity and property return separately.">
    <div className="space-y-6">
      <SectionCard eyebrow="Property filters" title="Choose the paid-cash period">
        <ReportPeriodFields from={from} to={to} onFromChange={setFrom} onToChange={setTo} onCurrentMonth={() => { setFrom("2023-01-01"); setTo(currentYearEnd()); }} quickPeriodLabel="All property history" />
      </SectionCard>

      <div className="rounded-2xl border border-sky-300/20 bg-sky-300/5 p-4 text-sm leading-6 text-slate-300"><strong className="text-sky-100">Definitions:</strong> <strong>Market gain/loss</strong> compares current reported value with purchase value. <strong>Property equity</strong> is current reported value less estimated mortgage balance. <strong>Cash result if sold today</strong> is property equity less all mortgage and property-expense cash paid. <strong>Annualized return (XIRR)</strong> also considers when each payment happened.</div>

      {!report ? <div className="panel grid min-h-72 place-items-center rounded-2xl text-slate-400">Loading properties…</div> : <>
        <SectionCard eyebrow="Property position" title="Enter current value and purchase value">
          <p className="-mt-3 mb-5 max-w-3xl text-sm leading-6 text-slate-400">Purchase value can include an INCC adjustment. The mortgage balance is calculated automatically as purchase value minus recorded Mortgage payments.</p>
          <div className="mb-5 max-w-xs"><label><span className="label">Valuation date</span><DateFilterInput value={valuationDate} onChange={(event) => setValuationDate(event.target.value)} /></label></div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{report.properties.map((property) => <div key={property.code} className="rounded-xl border border-slate-800 bg-slate-950/35 p-4"><p className="font-black text-slate-100">{property.name}</p><p className="mt-1 text-xs text-slate-500">Value: {property.reportedValue === null ? "Not entered" : `${formatCurrency(property.reportedValue)} · ${property.valuationDate}`}<br />Purchase: {property.purchaseValue === null ? "Not entered" : formatCurrency(property.purchaseValue)}<br />Balance: calculated from purchase less recorded payments</p><div className="mt-4"><span className="label">Current value (CAD)</span><OptionalCurrencyInput value={valuationDrafts[property.code]} onValueChange={(value) => setValuationDrafts((current) => ({ ...current, [property.code]: value }))} ariaLabel={`${property.name} current property value`} /></div><div className="mt-3"><span className="label">Purchase value (CAD)</span><OptionalCurrencyInput value={purchaseValueDrafts[property.code]} onValueChange={(value) => setPurchaseValueDrafts((current) => ({ ...current, [property.code]: value }))} ariaLabel={`${property.name} purchase value`} /></div><Button type="button" tone="secondary" className="mt-3 w-full" disabled={savingProperty === property.code || valuationDrafts[property.code] === undefined || purchaseValueDrafts[property.code] === undefined} onClick={() => void savePosition(property)}><Save size={15} /> {savingProperty === property.code ? "Saving…" : "Save position"}</Button></div>)}</div>
        </SectionCard>
        <SectionCard eyebrow="Value, balance and paid" title="Current property position">
          <p className="-mt-3 mb-5 max-w-3xl text-sm leading-6 text-slate-400">Estimated balance is purchase value minus Mortgage paid. Market gain/loss compares only value with purchase price.</p>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5"><Summary icon="value" label="Total reported value" value={reportedValuesComplete ? formatCurrency(reportedValueTotal) : "Incomplete"} tone="text-lime-200" /><Summary icon="count" label="Property equity" value={propertyPositionsComplete ? formatCurrency(propertyEquityTotal) : "Incomplete"} tone="text-lime-200" /><Summary icon="period" label={totalMarketGain >= 0 ? "Market gain" : "Market loss"} value={reportedValuesComplete && purchaseValuesComplete ? `${totalMarketGain >= 0 ? "+" : ""}${formatCurrency(totalMarketGain)}` : "Incomplete"} tone={totalMarketGain >= 0 ? "text-lime-200" : "text-rose-200"} /><Summary icon="life" label={totalCashResultIfSold >= 0 ? "Cash result if sold" : "Cash loss if sold"} value={propertyPositionsComplete ? `${totalCashResultIfSold >= 0 ? "+" : ""}${formatCurrency(totalCashResultIfSold)}` : "Incomplete"} tone={totalCashResultIfSold >= 0 ? "text-lime-200" : "text-rose-200"} /><Summary icon="period" label="Portfolio annualized return" value={annualPercent(report.portfolioAnnualizedReturn)} tone={report.portfolioAnnualizedReturn === null || report.portfolioAnnualizedReturn >= 0 ? "text-lime-200" : "text-rose-200"} /></div>
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">{report.properties.map((property) => {
            const marketGain = property.marketGain ?? 0;
            const cashResultIfSold = property.cashResultIfSold ?? 0;
            const annualizedReturn = property.annualizedReturn ?? 0;
            const hasMarketGain = property.marketGain !== null;
            const hasCashResult = property.cashResultIfSold !== null;
            const hasAnnualizedReturn = property.annualizedReturn !== null;
            return <article key={property.code} className="rounded-xl border border-slate-800 bg-slate-950/35 p-4"><h3 className="font-black text-slate-100">{property.name}</h3><dl className="mt-4 space-y-2 text-sm"><div className="flex justify-between gap-3"><dt className="text-slate-500">Reported value</dt><dd className="font-bold text-lime-200">{property.reportedValue === null ? "Not entered" : formatCurrency(property.reportedValue)}</dd></div><div className="flex justify-between gap-3"><dt className="text-slate-500">Purchase value</dt><dd className="font-semibold text-slate-200">{property.purchaseValue === null ? "Not entered" : formatCurrency(property.purchaseValue)}</dd></div><div className="flex justify-between gap-3"><dt className="font-bold text-slate-300">{marketGain >= 0 ? "Market gain" : "Market loss"}</dt><dd className={`font-black ${!hasMarketGain ? "text-slate-500" : marketGain >= 0 ? "text-lime-200" : "text-rose-200"}`}>{!hasMarketGain ? "Not entered" : `${marketGain >= 0 ? "+" : ""}${formatCurrency(marketGain)}`}</dd></div><div className="flex justify-between gap-3 border-t border-slate-800 pt-2"><dt className="text-slate-500">Estimated balance</dt><dd className="font-semibold text-rose-200">{property.mortgageBalance === null ? "Not entered" : `-${formatCurrency(property.mortgageBalance)}`}</dd></div><div className="flex justify-between gap-3"><dt className="font-bold text-slate-300">Property equity</dt><dd className="font-black text-lime-200">{property.equity === null ? "Not entered" : formatCurrency(property.equity)}</dd></div><div className="flex justify-between gap-3"><dt className="text-slate-500">Mortgage paid</dt><dd className="font-semibold text-slate-200">{formatCurrency(property.lifetimeMortgage)}</dd></div><div className="flex justify-between gap-3"><dt className="text-slate-500">Expenses paid</dt><dd className="font-semibold text-slate-200">{formatCurrency(property.lifetimeExpenses)}</dd></div><div className="flex justify-between gap-3 border-t border-slate-800 pt-2"><dt className="font-bold text-slate-300">Cash paid</dt><dd className="font-black text-rose-200">{formatCurrency(property.lifetimePaid)}</dd></div><div className="flex justify-between gap-3"><dt className="font-bold text-slate-300">{cashResultIfSold >= 0 ? "Cash result if sold" : "Cash loss if sold"}</dt><dd className={`font-black ${!hasCashResult ? "text-slate-500" : cashResultIfSold >= 0 ? "text-lime-200" : "text-rose-200"}`}>{!hasCashResult ? "Not entered" : `${cashResultIfSold >= 0 ? "+" : ""}${formatCurrency(cashResultIfSold)}`}</dd></div><div className="flex justify-between gap-3"><dt className="font-bold text-slate-300">Annualized return (XIRR)</dt><dd className={`font-black ${!hasAnnualizedReturn ? "text-slate-500" : annualizedReturn >= 0 ? "text-lime-200" : "text-rose-200"}`}>{annualPercent(property.annualizedReturn)}</dd></div></dl></article>;
          })}</div>
        </SectionCard>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Summary icon="period" label="Cash paid in period" value={formatCurrency(report.total)} tone="text-rose-200" />
          <Summary icon="life" label="Lifetime cash paid" value={formatCurrency(report.lifetimeCashPaid)} tone="text-rose-200" />
          <Summary icon="count" label="Properties tracked" value={String(report.properties.length)} />
          <Summary icon="value" label="Reported valuations" value={`${valuations} / ${report.properties.length}`} />
        </div>

        <SectionCard eyebrow="Annual cash paid" title="Payments by property and year">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><p className="max-w-2xl text-sm leading-6 text-slate-400">Each stacked column is the selected payment type in that year; colors separate the properties.</p><CostViewButtons value={costView} onChange={setCostView} /></div>
          <PropertyBars points={report.annual} properties={report.properties} costView={costView} selected={selectedProperties} onToggle={toggleProperty} />
        </SectionCard>

        <SectionCard eyebrow="Monthly property cash flow" title="Payments by month">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><p className="max-w-2xl text-sm leading-6 text-slate-400">Showing <strong className="text-slate-200">{costViewLabel}</strong>. Use the same period above to inspect a shorter range when the timeline is dense.</p><CostViewButtons value={costView} onChange={setCostView} /></div>
          <PropertyBars points={report.monthly} properties={report.properties} monthly costView={costView} selected={selectedProperties} onToggle={toggleProperty} />
        </SectionCard>

        <SectionCard eyebrow="Auditable property totals" title="Mortgage, expenses and valuation status">
          <div className="overflow-x-auto"><table className="min-w-full text-sm"><thead className="border-b border-slate-800 text-left text-xs uppercase tracking-wide text-slate-500"><tr><th className="pb-3 pr-5">Property</th><th className="pb-3 px-3 text-right">Mortgage</th><th className="pb-3 px-3 text-right">Expenses</th><th className="pb-3 px-3 text-right">Period paid</th><th className="pb-3 px-3 text-right">Lifetime paid</th><th className="pb-3 pl-3">Reported value</th></tr></thead><tbody>{report.properties.map((property) => <tr key={property.code} className="border-b border-slate-900 text-slate-200"><td className="py-4 pr-5 font-bold">{property.name}<span className="mt-1 block text-xs font-normal text-slate-500">{property.entryCount} entries in period</span></td><td className="px-3 py-4 text-right">{formatCurrency(property.mortgage)}</td><td className="px-3 py-4 text-right">{formatCurrency(property.expenses)}</td><td className="px-3 py-4 text-right font-bold text-rose-200">{formatCurrency(property.total)}</td><td className="px-3 py-4 text-right">{formatCurrency(property.lifetimePaid)}</td><td className="py-4 pl-3">{property.reportedValue === null ? <span className="text-slate-500">Not entered</span> : <><strong className="text-lime-200">{formatCurrency(property.reportedValue)}</strong><span className="mt-1 block text-xs text-slate-500">{property.valuationDate}</span></>}</td></tr>)}</tbody></table></div>
        </SectionCard>
      </>}
      {message && <p className="text-sm text-lime-200">{message}</p>}{error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
    </div>
  </AppShell>;
}

function CostViewButtons({ value, onChange }: { value: CostView; onChange: (value: CostView) => void }) {
  return <div className="flex flex-wrap gap-2"><Button type="button" tone={value === "all" ? "primary" : "secondary"} onClick={() => onChange("all")}>All paid</Button><Button type="button" tone={value === "mortgage" ? "primary" : "secondary"} onClick={() => onChange("mortgage")}>Mortgage only</Button><Button type="button" tone={value === "expenses" ? "primary" : "secondary"} onClick={() => onChange("expenses")}>Expenses only</Button></div>;
}
