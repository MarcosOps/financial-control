"use client";

import type { ReconciliationBatch } from "@financial/contracts";

async function response<T>(request: Promise<Response>): Promise<T> {
  const result = await request;
  const body = (await result.json().catch(() => null)) as { batch?: T; error?: string } | null;
  if (!result.ok) throw new Error(body?.error ?? "Reconciliation service is unavailable.");
  if (!body?.batch) throw new Error("Reconciliation service returned no import.");
  return body.batch;
}

export const reconciliationGateway = {
  importCsv: (source: string, file: File) => {
    const form = new FormData();
    form.set("source", source);
    form.set("file", file);
    return response<ReconciliationBatch>(fetch("/api/reconciliation/imports", { method: "POST", body: form }));
  },
  latest: async (source: string) => {
    const result = await fetch(`/api/reconciliation/imports?source=${encodeURIComponent(source)}`, { cache: "no-store" });
    const body = (await result.json().catch(() => null)) as { batch?: ReconciliationBatch | null; error?: string } | null;
    if (!result.ok) throw new Error(body?.error ?? "Reconciliation service is unavailable.");
    return body?.batch ?? null;
  },
  refresh: (batchId: string) =>
    response<ReconciliationBatch>(fetch(`/api/reconciliation/imports/${batchId}`, { cache: "no-store" })),
  async closeImport(batchId: string) {
    const result = await fetch(`/api/reconciliation/imports/${batchId}/close`, { method: "POST" });
    if (result.ok) return;
    const body = (await result.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "Could not close reconciliation import.");
  },
  applyMatches: (batchId: string, matches: Array<{ lineId: string; transactionId: string }>) =>
    response<ReconciliationBatch>(fetch(`/api/reconciliation/imports/${batchId}/apply`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ matches }),
    })),
};
