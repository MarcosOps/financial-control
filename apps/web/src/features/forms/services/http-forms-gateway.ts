"use client";

import type {
  BalanceKind,
  ExpenseDraft,
  FormsGateway,
  FormsMutationResult,
  FormsSnapshot,
  IncomeDraft,
  LedgerEntry,
} from "@financial/contracts";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    throw new Error(body?.error ?? "Forms service is unavailable.");
  }

  return response.json() as Promise<T>;
}

/** Browser adapter. It will keep working if the Forms API moves to another service. */
export const formsGateway: FormsGateway = {
  getSnapshot: () =>
    request<FormsSnapshot>("/api/forms/snapshot", { cache: "no-store" }),
  createExpense: (draft) =>
    request<FormsMutationResult>("/api/forms/expenses", {
      method: "POST",
      body: JSON.stringify(draft),
    }),
  createIncome: (draft) =>
    request<FormsMutationResult>("/api/forms/incomes", {
      method: "POST",
      body: JSON.stringify(draft),
    }),
  updateActualBalance: (kind: BalanceKind, name: string, actual: number) =>
    request<FormsSnapshot>("/api/forms/balances", {
      method: "PATCH",
      body: JSON.stringify({ kind, name, actual }),
    }),
  updateClosedStatement: (name: string, closedStatement: number) =>
    request<FormsSnapshot>("/api/forms/balances", {
      method: "PATCH",
      body: JSON.stringify({ kind: "card", name, closedStatement }),
    }),
};
