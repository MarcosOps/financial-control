"use client";

import type { ExpenseReportRow } from "@financial/contracts";
import { formatCurrency } from "@/lib/currency";

export function CategoryBreakdownRows({ rows, total, selected, onSelect }: {
  rows: ExpenseReportRow[];
  total: number;
  selected: string | null;
  onSelect: (label: string) => void;
}) {
  if (!rows.length) return <p className="py-6 text-sm text-slate-400">No expense data in this period.</p>;
  return <div className="space-y-2">{rows.map((row) => {
    const percentage = total === 0 ? 0 : (row.total / total) * 100;
    return <button key={row.label} type="button" onClick={() => onSelect(row.label)} className={`w-full rounded-xl border p-3 text-left transition ${selected === row.label ? "border-sky-300/50 bg-sky-300/10" : "border-slate-800 bg-slate-950/35 hover:border-slate-600"}`}><div className="flex items-center justify-between gap-4"><span className="font-bold text-slate-200">{row.label}</span><span className="whitespace-nowrap font-bold text-rose-200">{formatCurrency(row.total)}</span></div><div className="mt-2 flex items-center gap-3"><div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-sky-300" style={{ width: `${Math.min(percentage, 100)}%` }} /></div><span className="w-20 text-right text-xs text-slate-500">{percentage.toFixed(1)}% · {row.count}</span></div></button>;
  })}</div>;
}
