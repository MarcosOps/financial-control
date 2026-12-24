"use client";

import { useState } from "react";
import type {
  BalanceKind,
  CardBalance,
  CashBalance,
} from "@financial/contracts";
import { Landmark, WalletCards } from "lucide-react";
import { SectionCard } from "@/components/ui/section-card";
import { CurrencyInput } from "@/components/ui/currency-input";
import { formatCurrency, formatSignedCurrency, moneyTone } from "@/lib/currency";

function differenceTone(value: number) {
  if (value < 0) return "text-rose-300";
  return Math.abs(value) < 0.005 ? "text-lime-300" : "text-amber-300";
}

function BalanceCurrencyInput({ value, ariaLabel, onCommit }: {
  value: number | null;
  ariaLabel: string;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(value ?? 0);
  const [changed, setChanged] = useState(false);
  return <CurrencyInput value={draft} ariaLabel={ariaLabel} onValueChange={(nextValue) => { setDraft(nextValue); setChanged(true); }} onBlur={() => { if (changed) onCommit(draft); }} />;
}

function BalanceTable({
  balances,
  kind,
  withLimit = false,
  onUpdateActual,
  onUpdateClosedStatement,
}: {
  balances: Array<CashBalance | CardBalance>;
  kind: BalanceKind;
  withLimit?: boolean;
  onUpdateActual: (
    kind: BalanceKind,
    name: string,
    actual: number,
  ) => Promise<void>;
  onUpdateClosedStatement?: (name: string, closedStatement: number) => Promise<void>;
}) {
  const [message, setMessage] = useState("");

  async function saveActual(name: string, rawValue: string) {
    const actual = Number(rawValue);
    if (!Number.isFinite(actual) || actual < 0) {
      setMessage("Actual balance must be zero or a positive number.");
      return;
    }
    try {
      await onUpdateActual(kind, name, actual);
      setMessage(`${name} saved.`);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not save actual balance.",
      );
    }
  }

  async function saveClosedStatement(name: string, rawValue: string) {
    const closedStatement = Number(rawValue);
    if (!Number.isFinite(closedStatement) || closedStatement < 0) {
      setMessage("Closed statement must be zero or a positive number.");
      return;
    }
    if (!onUpdateClosedStatement) return;
    try {
      await onUpdateClosedStatement(name, closedStatement);
      setMessage(`${name} closed statement saved.`);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not save closed statement.",
      );
    }
  }

  return (
    <div className="overflow-x-auto">
      <p className="mb-3 text-xs leading-5 text-slate-500">
        Edit an Actual value and leave the field to save it. For cards, enter
        the Closed statement after each closing. Calculated, Difference and
        Next statement are read-only.
      </p>
      <table className="w-full table-fixed text-left text-sm">
        <colgroup>
          <col className={withLimit ? "w-[16%]" : "w-[25%]"} />
          {withLimit && <col className="w-[18%]" />}
          <col className={withLimit ? "w-[17%]" : "w-[25%]"} />
          <col className={withLimit ? "w-[17%]" : "w-[25%]"} />
          <col className={withLimit ? "w-[16%]" : "w-[25%]"} />
          {withLimit && <col className="w-[16%]" />}
        </colgroup>
        <thead className="border-b border-slate-700/70 text-[0.68rem] uppercase tracking-wide text-slate-500 sm:text-xs sm:tracking-wider">
          <tr>
            <th className="pb-3 font-bold">Account</th>
            {withLimit && <th className="pb-3 text-right font-bold">Closed statement</th>}
            <th className="pb-3 text-right font-bold">Actual</th>
            <th className="pb-3 text-right font-bold">Calculated</th>
            <th className="pb-3 text-right font-bold">Difference</th>
            {withLimit && (
              <th className="pb-3 text-right font-bold">Next statement</th>
            )}
          </tr>
        </thead>
        <tbody>
          {balances.map((balance) => {
            // Mirrors Forms!I8 and Forms!I12:I15: Calculated (H) - Actual (G).
            const difference = balance.calculated - balance.actual;
            const closedStatement = "closedStatement" in balance
              ? balance.closedStatement
              : null;
            const nextStatement = closedStatement === null
              ? null
              : closedStatement === 0
                ? 0
                : balance.actual - closedStatement;
            return (
              <tr
                key={balance.name}
                className="border-b border-slate-800/90 last:border-0"
              >
                <td className="truncate py-3 font-semibold text-slate-200">
                  {balance.name}
                </td>
                {withLimit && (
                  <td className="py-2 text-right">
                    <div className="ml-auto max-w-28"><BalanceCurrencyInput key={`${balance.name}-${closedStatement ?? "none"}`} value={closedStatement} ariaLabel={`${balance.name} closed statement balance`} onCommit={(value) => void saveClosedStatement(balance.name, String(value))} /></div>
                  </td>
                )}
                <td className="py-2 text-right">
                  <div className="ml-auto max-w-28"><BalanceCurrencyInput key={`${balance.name}-${balance.actual}`} value={balance.actual} ariaLabel={`${balance.name} actual balance`} onCommit={(value) => void saveActual(balance.name, String(value))} /></div>
                </td>
                <td className={`whitespace-nowrap py-3 text-right ${moneyTone(balance.calculated, "text-slate-300")}`}>
                  {formatCurrency(balance.calculated)}
                </td>
                <td
                  className={`whitespace-nowrap py-3 text-right font-bold ${
                    differenceTone(difference)
                  }`}
                >
                  {formatSignedCurrency(difference)}
                </td>
                {withLimit && (
                  <td className={`whitespace-nowrap py-3 text-right ${nextStatement === null ? "text-slate-300" : moneyTone(nextStatement, "text-slate-300")}`}>
                    {nextStatement === null
                      ? "—"
                      : formatCurrency(nextStatement)}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {message && (
        <p role="status" className="mt-3 text-sm text-slate-400">{message}</p>
      )}
    </div>
  );
}

export function BalancePanel({
  cashBalances,
  cardBalances,
  onUpdateActual,
  onUpdateClosedStatement,
}: {
  cashBalances: CashBalance[];
  cardBalances: CardBalance[];
  onUpdateActual: (
    kind: BalanceKind,
    name: string,
    actual: number,
  ) => Promise<void>;
  onUpdateClosedStatement: (name: string, closedStatement: number) => Promise<void>;
}) {
  const cashCalculated = cashBalances.reduce(
    (total, item) => total + item.calculated,
    0,
  );
  const cardCalculated = cardBalances.reduce(
    (total, item) => total + item.calculated,
    0,
  );

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <SectionCard eyebrow="Forms health check" title="Cash balance">
        <div className="mb-5 flex items-center justify-between rounded-xl border border-slate-700/70 bg-slate-950/40 p-3">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-300">
            <Landmark size={17} className="text-sky-300" /> Calculated total
          </span>
          <strong className={`text-lg ${moneyTone(cashCalculated, "text-slate-50")}`}>
            {formatCurrency(cashCalculated)}
          </strong>
        </div>
        <BalanceTable
          balances={cashBalances}
          kind="cash"
          onUpdateActual={onUpdateActual}
        />
      </SectionCard>
      <SectionCard eyebrow="Forms health check" title="Credit card balance">
        <div className="mb-5 flex items-center justify-between rounded-xl border border-slate-700/70 bg-slate-950/40 p-3">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-300">
            <WalletCards size={17} className="text-sky-300" /> Calculated total
          </span>
          <strong className={`text-lg ${moneyTone(cardCalculated, "text-slate-50")}`}>
            {formatCurrency(cardCalculated)}
          </strong>
        </div>
        <BalanceTable
          balances={cardBalances}
          kind="card"
          withLimit
          onUpdateActual={onUpdateActual}
          onUpdateClosedStatement={onUpdateClosedStatement}
        />
      </SectionCard>
    </div>
  );
}
