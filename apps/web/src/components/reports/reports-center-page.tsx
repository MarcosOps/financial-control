import type { LucideIcon } from "lucide-react";
import { ArrowRight, BarChart3, Building2, PieChart, Scale, TrendingUp } from "lucide-react";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { SectionCard } from "@/components/ui/section-card";

type ReportCard = {
  title: string;
  description: string;
  source: string;
  scope: string;
  icon: LucideIcon;
  href?: string;
};

const reports: ReportCard[] = [
  { title: "Expenses overview", description: "Review expense totals, categories, subcategories and payment sources.", source: "Active ledger and approved historical imports", scope: "Selected period; excludes transfers and voided entries.", icon: PieChart, href: "/reports/expenses" },
  { title: "Comparison report", description: "Compare the selected period with the immediately preceding period.", source: "Active ledger and approved historical imports", scope: "Categories and subcategories; equal-length periods.", icon: BarChart3, href: "/reports/comparison" },
  { title: "Income analytic", description: "Review monthly salary and extra income with annual total trend.", source: "Active ledger and approved historical imports", scope: "Selected year; income categories and monthly totals.", icon: TrendingUp, href: "/reports/income-analytic" },
  { title: "Balance of years", description: "Compare annual income, savings and core expense groups over time.", source: "Excel history, approved historical imports and active ledger", scope: "2014 onward; current ledger years remain live.", icon: BarChart3, href: "/reports/balance-of-years" },
  { title: "Cash flow", description: "Income, expenses, net result and savings rate over time.", source: "Active entries and approved historical imports", scope: "Selected period; excludes transfers and voided entries.", icon: TrendingUp, href: "/reports/cash-flow" },
  { title: "Budget", description: "Track spending against monthly category targets.", source: "Active expenses and historical imports with monthly targets", scope: "Category-parent targets; excludes transfers and voided entries.", icon: Scale, href: "/reports/budget" },
  { title: "Properties", description: "Track mortgage, expenses, local rental income, equity and net capital invested for each property.", source: "Mapped property expenses plus the dedicated rental-income ledger", scope: "Rental income stays in property analysis; it does not change personal cash or Income.", icon: Building2, href: "/reports/properties" },
];

export function ReportsCenterPage() {
  return (
    <AppShell title="Reports" description="A focused collection of auditable financial reports. Each report has a defined purpose, scope and data source.">
      <div className="space-y-6">
        <SectionCard eyebrow="Reports center" title="Choose a report">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {reports.map((report) => {
              const Icon = report.icon;
              return <article key={report.title} className="panel flex min-h-60 flex-col rounded-2xl p-5">
                <div className="mb-5 flex items-start justify-between gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-300/10 text-sky-200"><Icon size={20} /></span><span className={`rounded-full px-2.5 py-1 text-xs font-black ${report.href ? "bg-lime-300/10 text-lime-200" : "bg-slate-800 text-slate-400"}`}>{report.href ? "Available" : "Planned"}</span></div>
                <h2 className="text-lg font-black text-slate-100">{report.title}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-400">{report.description}</p>
                <dl className="mt-4 space-y-2 text-xs leading-5"><div><dt className="inline font-bold uppercase tracking-wide text-slate-500">Source: </dt><dd className="inline text-slate-300">{report.source}</dd></div><div><dt className="inline font-bold uppercase tracking-wide text-slate-500">Scope: </dt><dd className="inline text-slate-300">{report.scope}</dd></div></dl>
                <div className="mt-auto pt-5">{report.href ? <Link href={report.href} className="inline-flex items-center gap-2 text-sm font-black text-sky-200 hover:text-sky-100">Open report <ArrowRight size={16} /></Link> : <span className="text-sm font-bold text-slate-500">Available in a future delivery</span>}</div>
              </article>;
            })}
          </div>
        </SectionCard>
      </div>
    </AppShell>
  );
}
