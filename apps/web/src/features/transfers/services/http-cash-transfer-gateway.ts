"use client";

import type { AccountTransfer, CashTransferDraft, FormsSnapshot, InvestmentCashTransferDraft, InvestmentTradeBalance } from "@financial/contracts";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  const body = (await response.json().catch(() => null)) as T & { error?: string } | null;
  if (!response.ok) throw new Error(body?.error ?? "Transfers service is unavailable.");
  return body as T;
}

export const cashTransferGateway = {
  snapshot: () => request<FormsSnapshot>("/api/transfers"),
  create: (draft: CashTransferDraft) => request<FormsSnapshot>("/api/transfers", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(draft),
  }),
  async history() {
    const result = await request<{ transfers: AccountTransfer[] }>("/api/transfers/history");
    return result.transfers;
  },
  voidManual: (id: string) => request<FormsSnapshot>(`/api/transfers/${id}/void`, { method: "POST" }),
};

export const investmentCashTransferGateway = {
  create: (draft: InvestmentCashTransferDraft) => request<FormsSnapshot>("/api/investments/cash-transfers", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(draft),
  }),
  async tradeBalances() {
    const result = await request<{ balances: InvestmentTradeBalance[] }>("/api/investments/trade-balances");
    return result.balances;
  },
};
