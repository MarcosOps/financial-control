import { NextResponse } from "next/server";
import type { RegisteredSavingsDraft } from "@financial/contracts";
import { postgresRegisteredSavingsService } from "@/features/transfers/services/postgres-registered-savings-service";

export async function POST(request: Request) {
  const draft = await request.json().catch(() => null) as Partial<RegisteredSavingsDraft> | null;
  if (!draft || typeof draft.date !== 'string' || typeof draft.account !== 'string' || typeof draft.direction !== 'string' || typeof draft.amount !== 'number') {
    return NextResponse.json({ error: 'Invalid registered savings payload.' }, { status: 400 });
  }
  try {
    return NextResponse.json(await postgresRegisteredSavingsService.create(draft as RegisteredSavingsDraft), { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not record registered savings.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
