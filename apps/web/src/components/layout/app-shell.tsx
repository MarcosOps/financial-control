import type { ReactNode } from "react";
import { Database, Sparkles } from "lucide-react";
import Link from "next/link";

export function AppShell({
  children,
  title = "Forms",
  description =
    "Daily entry screen. Data is persisted in PostgreSQL and does not change your Excel file.",
}: {
  children: ReactNode;
  title?: string;
  description?: string;
}) {
  return (
    <main className="mx-auto min-h-screen max-w-7xl px-4 py-6 sm:px-8 sm:py-10">
      <header className="mb-8 flex flex-col gap-5 border-b border-slate-700/50 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-sky-300">
            <Sparkles size={15} aria-hidden="true" /> Financial control
          </div>
          <h1 className="text-3xl font-black tracking-tight text-slate-50 sm:text-4xl">
            {title}
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">
            {description}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
          <nav
            aria-label="Main navigation"
            className="flex rounded-xl border border-slate-700 bg-slate-950/45 p-1 text-sm font-bold"
          >
            <Link
              className="rounded-lg px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white"
              href="/"
            >
              Forms
            </Link>
            <Link
              className="rounded-lg px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white"
              href="/dashboard"
            >
              Dashboard
            </Link>
            <Link
              className="rounded-lg px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white"
              href="/transfers"
            >
              Transfers
            </Link>
            <Link
              className="rounded-lg px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white"
              href="/investments"
            >
              Investments
            </Link>
            <Link
              className="rounded-lg px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white"
              href="/income"
            >
              Income
            </Link>
            <Link
              className="rounded-lg px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white"
              href="/expenses"
            >
              Expenses
            </Link>
            <Link
              className="rounded-lg px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white"
              href="/reconciliation"
            >
              Reconcile
            </Link>
            <Link
              className="rounded-lg px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white"
              href="/reports"
            >
              Reports
            </Link>
            <Link
              className="rounded-lg px-3 py-2 text-slate-300 hover:bg-slate-800 hover:text-white"
              href="/catalog"
            >
              Catalog
            </Link>
          </nav>
          <div className="inline-flex items-center gap-2 rounded-full border border-lime-300/25 bg-lime-300/10 px-3 py-1.5 text-xs font-bold text-lime-200">
            <Database size={14} aria-hidden="true" /> PostgreSQL
          </div>
        </div>
      </header>
      {children}
    </main>
  );
}
