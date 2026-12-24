"use client";

import type { GroupRrspGateway, GroupRrspReport, GroupRrspUpdateDraft } from "@financial/contracts";

async function response<T>(request: Promise<Response>): Promise<T> {
  const result = await request;
  if (!result.ok) {
    const body = await result.json().catch(() => null) as { error?: string } | null;
    throw new Error(body?.error ?? "Group RRSP service is unavailable.");
  }
  return result.json() as Promise<T>;
}

export const groupRrspGateway: GroupRrspGateway = {
  getReport: () => response<GroupRrspReport>(fetch("/api/investments/group-rrsp", { cache: "no-store" })),
  createUpdate: (draft) => response<GroupRrspReport>(fetch("/api/investments/group-rrsp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(draft),
  })),
  correct: (id, draft) => response<GroupRrspReport>(fetch(`/api/investments/group-rrsp/${id}/correct`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(draft),
  })),
  async void(id) {
    await response<{ ok: true }>(fetch(`/api/investments/group-rrsp/${id}/void`, { method: "POST" }));
  },
};
