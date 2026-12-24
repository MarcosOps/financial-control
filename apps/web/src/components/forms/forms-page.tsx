"use client";

import { AppShell } from "@/components/layout/app-shell";
import { BalancePanel } from "@/components/forms/balance-panel";
import { ExpenseForm } from "@/components/forms/expense-form";
import { IncomeForm } from "@/components/forms/income-form";
import { RecentEntries } from "@/components/forms/recent-entries";
import { useFormsDemo } from "@/features/forms/hooks/use-forms-demo";

export function FormsPage() {
  const {
    snapshot,
    catalog,
    saveExpense,
    saveIncome,
    updateActualBalance,
    updateClosedStatement,
  } = useFormsDemo();
  const ready = snapshot !== null && catalog !== null;

  return (
    <AppShell>
      {!ready
        ? (
          <div className="panel flex min-h-72 items-center justify-center rounded-2xl text-slate-400">
            Loading Forms services...
          </div>
        )
        : (
          <div className="space-y-6">
            <BalancePanel
              cashBalances={snapshot.cashBalances}
              cardBalances={snapshot.cardBalances}
              onUpdateActual={updateActualBalance}
              onUpdateClosedStatement={updateClosedStatement}
            />
            <div className="grid gap-5 lg:grid-cols-2">
              <ExpenseForm catalog={catalog} onSubmit={saveExpense} />
              <IncomeForm catalog={catalog} onSubmit={saveIncome} />
            </div>
            <RecentEntries entries={snapshot.recentEntries} />
          </div>
        )}
    </AppShell>
  );
}
