import { NextResponse } from "next/server";
import { postgresLedgerService } from "@/features/ledger/services/postgres-ledger-service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  try {
    await postgresLedgerService.voidEntry(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not void transaction.";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
