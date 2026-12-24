import type { LedgerEntry } from "@financial/contracts";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { SectionCard } from "@/components/ui/section-card";
import { formatSignedCurrency, moneyTone } from "@/lib/currency";

function sourceLabel(source?: string) {
  return source === "WS_VISA" ? "WS VISA" : source ?? "Income";
}

export function RecentEntries({ entries }: { entries: LedgerEntry[] }) {
  return (
    <SectionCard eyebrow="Persisted ledger" title="Recent entries">
      <p className="-mt-3 mb-4 text-sm text-slate-400">
        Entries remain after refreshing or restarting Forms.
      </p>
      <div className="space-y-2">
        {entries.slice(0, 6).map((entry) => {
          const isExpense = entry.kind === "expense";
            const signedAmount = isExpense ? -entry.amount : entry.amount;
          return (
            <div
              key={entry.id}
              className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/35 p-3"
            >
              <span
                className={`grid size-9 place-items-center rounded-full ${
                  isExpense
                    ? "bg-rose-400/10 text-rose-300"
                    : "bg-lime-300/10 text-lime-300"
                }`}
              >
                {isExpense
                  ? <ArrowUpRight size={17} />
                  : <ArrowDownLeft size={17} />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-slate-200">
                  {entry.subcategory
                    ? <>{entry.category} <span className="text-slate-500">›</span> {entry.subcategory}</>
                    : entry.category}
                </p>
                <p className="text-xs text-slate-500">
                  {entry.date} · {sourceLabel(entry.source)}
                </p>
              </div>
              <span
                className={`font-bold ${moneyTone(signedAmount, isExpense ? "text-rose-200" : "text-lime-200")}`}
              >
                {formatSignedCurrency(signedAmount)}
              </span>
            </div>
          );
        })}
      </div>
    </SectionCard>
  );
}
