import { NextResponse } from "next/server";
import { postgresReconciliationService } from "@/features/reconciliation/services/postgres-reconciliation-service";

/** Reloads suggestions against the current active Ledger without changing data. */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    return NextResponse.json({ batch: await postgresReconciliationService.getBatch(id) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not refresh reconciliation import.";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
