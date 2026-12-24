"use client";

import type { PortfolioActivityDraft, PortfolioReport } from "@financial/contracts";

async function response<T>(request: Promise<Response>): Promise<T> {
  const result = await request;
  if (!result.ok) {
    const body = await result.json().catch(() => null) as { error?: string } | null;
    throw new Error(body?.error ?? "Crypto investment service is unavailable.");
  }
  return result.json() as Promise<T>;
}

export const cryptoPortfolioGateway = {
  getReport: () => response<PortfolioReport>(fetch("/api/investments/crypto", { cache: "no-store" })),
  create: (draft: PortfolioActivityDraft) => response<PortfolioReport>(fetch("/api/investments/crypto", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(draft) })),
  correct: (id: string, draft: PortfolioActivityDraft) => response<PortfolioReport>(fetch(`/api/investments/crypto/${id}/correct`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(draft) })),
  async void(id: string) { await response<{ ok: true }>(fetch(`/api/investments/crypto/${id}/void`, { method: "POST" })); },
  refreshQuotes: () => response<PortfolioReport>(fetch("/api/investments/crypto/refresh-quotes", { method: "POST" })),
};
