import { NextResponse } from "next/server";
import { postgresCryptoPortfolioService } from "@/features/investments/services/postgres-non-registered-portfolio-service";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try { const { id } = await params; await postgresCryptoPortfolioService.void(id); return NextResponse.json({ ok: true }); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not delete Crypto activity." }, { status: 400 }); }
}
