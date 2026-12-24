import { NextResponse } from "next/server";
import { postgresReconciliationService } from "@/features/reconciliation/services/postgres-reconciliation-service";

type Match = { lineId?: unknown; transactionId?: unknown };

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const body: unknown = await request.json().catch(() => null);
  const matches = body && typeof body === "object" ? (body as { matches?: Match[] }).matches : null;
  if (!Array.isArray(matches) || matches.some((match) => typeof match.lineId !== "string" || typeof match.transactionId !== "string")) {
    return NextResponse.json({ error: "Invalid selected matches." }, { status: 400 });
  }
  try {
    const { id } = await context.params;
    const batch = await postgresReconciliationService.applyMatches(id, matches as Array<{ lineId: string; transactionId: string }>);
    return NextResponse.json({ batch });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not apply reconciliation.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
