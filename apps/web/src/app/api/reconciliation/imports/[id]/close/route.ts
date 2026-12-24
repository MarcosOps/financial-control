import { NextResponse } from "next/server";
import { postgresReconciliationService } from "@/features/reconciliation/services/postgres-reconciliation-service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    await postgresReconciliationService.closeImport(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not close reconciliation import.";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
