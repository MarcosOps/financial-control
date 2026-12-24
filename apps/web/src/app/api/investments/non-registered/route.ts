import { NextResponse } from "next/server";
import type { PortfolioActivityDraft } from "@financial/contracts";
import { postgresNonRegisteredPortfolioService } from "@/features/investments/services/postgres-non-registered-portfolio-service";

export async function GET() {
  return NextResponse.json(await postgresNonRegisteredPortfolioService.getReport());
}

export async function POST(request: Request) {
  const draft = await request.json().catch(() => null) as Partial<PortfolioActivityDraft> | null;
  if (!draft || typeof draft.date !== "string" || (draft.kind !== "BUY" && draft.kind !== "SELL") || typeof draft.symbol !== "string" || typeof draft.securityName !== "string" || typeof draft.quantity !== "number" || typeof draft.unitPrice !== "number" || typeof draft.commission !== "number") {
    return NextResponse.json({ error: "Invalid Non-registered trade." }, { status: 400 });
  }
  try { return NextResponse.json(await postgresNonRegisteredPortfolioService.create(draft as PortfolioActivityDraft), { status: 201 }); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not save investment activity." }, { status: 400 }); }
}
