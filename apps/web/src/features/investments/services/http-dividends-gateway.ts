"use client";

import type { DividendDraft, DividendEntry, DividendReport, DividendsGateway } from "@financial/contracts";

async function response<T>(request: Promise<Response>): Promise<T> {
  const result = await request;
  if (!result.ok) {
    const body = (await result.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "Dividend service is unavailable.");
  }
  return result.json() as Promise<T>;
}

export const dividendsGateway: DividendsGateway = {
  getReport: () => response<DividendReport>(fetch("/api/investments/dividends", { cache: "no-store" })),
  create: (draft: DividendDraft) => response<DividendEntry>(fetch("/api/investments/dividends", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(draft),
  })),
  correct: (id: string, draft: DividendDraft) => response<DividendEntry>(fetch(`/api/investments/dividends/${id}/correct`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(draft),
  })),
  async void(id: string) {
    await response<{ ok: true }>(fetch(`/api/investments/dividends/${id}/void`, { method: "POST" }));
  },
};
