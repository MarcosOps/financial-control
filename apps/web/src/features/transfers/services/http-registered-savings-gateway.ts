"use client";

import type { FormsSnapshot, RegisteredSavingsDraft } from "@financial/contracts";

export const registeredSavingsGateway = {
  async create(draft: RegisteredSavingsDraft): Promise<FormsSnapshot> {
    const response = await fetch('/api/registered-savings', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(draft),
    });
    const body = (await response.json().catch(() => null)) as FormsSnapshot & { error?: string } | null;
    if (!response.ok) throw new Error(body?.error ?? 'Could not record registered savings.');
    return body as FormsSnapshot;
  },
};
