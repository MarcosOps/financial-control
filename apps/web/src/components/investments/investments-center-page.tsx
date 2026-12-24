import type { LucideIcon } from "lucide-react";
import { ArrowRight, BadgeDollarSign, Bitcoin, Landmark, LineChart } from "lucide-react";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { SectionCard } from "@/components/ui/section-card";

type InvestmentCard = {
  title: string;
  description: string;
  source: string;
  scope: string;
  icon: LucideIcon;
  href?: string;
};

const investments: InvestmentCard[] = [
  { title: "Dividends", description: "Record Wealthsimple dividends and review annual, symbol and monthly performance.", source: "Wealthsimple activities export and manual entries", scope: "TFSA, RRSP (Wealthsimple) and Non-registered.", icon: BadgeDollarSign, href: "/investments/dividends" },
  { title: "TFSA", description: "Positions, buys, sells, performance, allocation and auditable activity.", source: "Wealthsimple activities export and shared dividend ledger", scope: "Tax-Free Savings Account at Wealthsimple.", icon: Landmark, href: "/investments/tfsa" },
  { title: "RRSP (Wealthsimple)", description: "Positions, buys, sells, performance, allocation and auditable activity.", source: "Wealthsimple activities export and shared dividend ledger", scope: "Personal RRSP at Wealthsimple, separate from Group RRSP (Sun Life).", icon: Landmark, href: "/investments/rrsp" },
  { title: "Non-registered", description: "Positions, buys, sells, adjusted cost base, prices, dividends, fees and tax.", source: "Wealthsimple activities export, dividend ledger and Twelve Data", scope: "Non-registered Wealthsimple account.", icon: LineChart, href: "/investments/non-registered" },
  { title: "Group RRSP (Sun Life)", description: "Employer plan balance, contributions and investment return.", source: "Manual contribution and statement updates", scope: "Separate from the personal Wealthsimple RRSP.", icon: Landmark, href: "/investments/group-rrsp" },
  { title: "Crypto", description: "Current positions, buys, sells, performance, allocation and auditable activity.", source: "CRYPTO workbook summary and manual entries", scope: "Separate crypto account, valued in CAD.", icon: Bitcoin, href: "/investments/crypto" },
];

export function InvestmentsCenterPage() {
  return <AppShell title="Investments" description="A focused area for investment records, account snapshots and performance analysis.">
    <SectionCard eyebrow="Investments center" title="Choose an investment area">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {investments.map((investment) => {
          const Icon = investment.icon;
          return <article key={investment.title} className="panel flex min-h-60 flex-col rounded-2xl p-5">
            <div className="mb-5 flex items-start justify-between gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-300/10 text-sky-200"><Icon size={20} /></span><span className={`rounded-full px-2.5 py-1 text-xs font-black ${investment.href ? "bg-lime-300/10 text-lime-200" : "bg-slate-800 text-slate-400"}`}>{investment.href ? "Available" : "Planned"}</span></div>
            <h2 className="text-lg font-black text-slate-100">{investment.title}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-400">{investment.description}</p>
            <dl className="mt-4 space-y-2 text-xs leading-5"><div><dt className="inline font-bold uppercase tracking-wide text-slate-500">Source: </dt><dd className="inline text-slate-300">{investment.source}</dd></div><div><dt className="inline font-bold uppercase tracking-wide text-slate-500">Scope: </dt><dd className="inline text-slate-300">{investment.scope}</dd></div></dl>
            <div className="mt-auto pt-5">{investment.href ? <Link href={investment.href} className="inline-flex items-center gap-2 text-sm font-black text-sky-200 hover:text-sky-100">Open area <ArrowRight size={16} /></Link> : <span className="text-sm font-bold text-slate-500">Available in a future delivery</span>}</div>
          </article>;
        })}
      </div>
    </SectionCard>
  </AppShell>;
}
