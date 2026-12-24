"use client";

import type { PortfolioActivityDraft, PortfolioGateway, PortfolioReport } from "@financial/contracts";

async function response<T>(request: Promise<Response>): Promise<T> {
  const result = await request;
  if (!result.ok) {
    const body = await result.json().catch(() => null) as { error?: string } | null;
    throw new Error(body?.error ?? "Non-registered investment service is unavailable.");
  }
  return result.json() as Promise<T>;
}

export const nonRegisteredPortfolioGateway: PortfolioGateway = {
  getNonRegisteredReport: () => response<PortfolioReport>(fetch("/api/investments/non-registered", { cache: "no-store" })),
  createNonRegisteredActivity: (draft) => response<PortfolioReport>(fetch("/api/investments/non-registered", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(draft) })),
  correctNonRegisteredActivity: (id, draft) => response<PortfolioReport>(fetch(`/api/investments/non-registered/${id}/correct`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(draft) })),
  async voidNonRegisteredActivity(id) { await response<{ ok: true }>(fetch(`/api/investments/non-registered/${id}/void`, { method: "POST" })); },
  refreshNonRegisteredQuotes: () => response<PortfolioReport>(fetch("/api/investments/non-registered/refresh-quotes", { method: "POST" })),
};
