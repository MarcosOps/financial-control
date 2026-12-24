import { NextResponse } from "next/server";
import type { PortfolioActivityDraft } from "@financial/contracts";
import { postgresRrspWealthsimplePortfolioService } from "@/features/investments/services/postgres-non-registered-portfolio-service";

function validDraft(value: Partial<PortfolioActivityDraft> | null): value is PortfolioActivityDraft {
  return Boolean(value && typeof value.date === "string" && (value.kind === "BUY" || value.kind === "SELL") && typeof value.symbol === "string" && typeof value.securityName === "string" && typeof value.quantity === "number" && typeof value.unitPrice === "number" && typeof value.commission === "number");
}

export async function GET() {
  return NextResponse.json(await postgresRrspWealthsimplePortfolioService.getReport());
}

export async function POST(request: Request) {
  const draft = await request.json().catch(() => null) as Partial<PortfolioActivityDraft> | null;
  if (!validDraft(draft)) return NextResponse.json({ error: "Invalid RRSP trade." }, { status: 400 });
  try { return NextResponse.json(await postgresRrspWealthsimplePortfolioService.create(draft), { status: 201 }); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not save RRSP activity." }, { status: 400 }); }
}
