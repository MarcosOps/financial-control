"use client";

import type {
  LedgerFilters,
  LedgerGateway,
  LedgerPageData,
} from "@financial/contracts";

function query(filters: LedgerFilters) {
  const parameters = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) {
    if (value) parameters.set(name, value);
  }
  const encoded = parameters.toString();
  return encoded ? `?${encoded}` : "";
}

async function request(path: string, filters: LedgerFilters) {
  const response = await fetch(`${path}${query(filters)}`, { cache: "no-store" });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "Ledger service is unavailable.");
  }
  return response.json() as Promise<LedgerPageData>;
}

async function mutate(path: string, body?: unknown) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const responseBody = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(responseBody?.error ?? "Could not change ledger entry.");
  }
}

export const ledgerGateway: LedgerGateway = {
  getExpenses: (filters) => request("/api/ledger/expenses", filters),
  getIncome: (filters) => request("/api/ledger/income", filters),
  voidEntry: (id) => mutate(`/api/ledger/transactions/${id}/void`),
  correctExpense: (id, draft) =>
    mutate(`/api/ledger/transactions/${id}/correct`, { kind: "expense", ...draft }),
  correctIncome: (id, draft) =>
    mutate(`/api/ledger/transactions/${id}/correct`, { kind: "income", ...draft }),
};
