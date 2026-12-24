import { NextResponse } from "next/server";
import type { PortfolioActivityDraft } from "@financial/contracts";
import { postgresNonRegisteredPortfolioService } from "@/features/investments/services/postgres-non-registered-portfolio-service";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const draft = await request.json().catch(() => null) as Partial<PortfolioActivityDraft> | null;
  if (!draft || typeof draft.date !== "string" || (draft.kind !== "BUY" && draft.kind !== "SELL") || typeof draft.symbol !== "string" || typeof draft.securityName !== "string" || typeof draft.quantity !== "number" || typeof draft.unitPrice !== "number" || typeof draft.commission !== "number") return NextResponse.json({ error: "Invalid Non-registered trade correction." }, { status: 400 });
  try { const { id } = await params; return NextResponse.json(await postgresNonRegisteredPortfolioService.correct(id, draft as PortfolioActivityDraft)); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not correct investment activity." }, { status: 400 }); }
}
