"use client";

import type { PortfolioActivityDraft, PortfolioReport } from "@financial/contracts";

async function response<T>(request: Promise<Response>): Promise<T> {
  const result = await request;
  if (!result.ok) {
    const body = await result.json().catch(() => null) as { error?: string } | null;
    throw new Error(body?.error ?? "RRSP investment service is unavailable.");
  }
  return result.json() as Promise<T>;
}

export const rrspWealthsimplePortfolioGateway = {
  getReport: () => response<PortfolioReport>(fetch("/api/investments/rrsp", { cache: "no-store" })),
  create: (draft: PortfolioActivityDraft) => response<PortfolioReport>(fetch("/api/investments/rrsp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(draft) })),
  correct: (id: string, draft: PortfolioActivityDraft) => response<PortfolioReport>(fetch(`/api/investments/rrsp/${id}/correct`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(draft) })),
  async void(id: string) { await response<{ ok: true }>(fetch(`/api/investments/rrsp/${id}/void`, { method: "POST" })); },
  refreshQuotes: () => response<PortfolioReport>(fetch("/api/investments/rrsp/refresh-quotes", { method: "POST" })),
};
