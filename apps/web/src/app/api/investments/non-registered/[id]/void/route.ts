import { NextResponse } from "next/server";
import { postgresNonRegisteredPortfolioService } from "@/features/investments/services/postgres-non-registered-portfolio-service";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try { const { id } = await params; await postgresNonRegisteredPortfolioService.void(id); return NextResponse.json({ ok: true }); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not delete investment activity." }, { status: 400 }); }
}
