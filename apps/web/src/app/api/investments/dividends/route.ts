import { NextResponse } from "next/server";
import type { DividendDraft } from "@financial/contracts";
import { postgresDividendsService } from "@/features/investments/services/postgres-dividends-service";

export async function GET() {
  return NextResponse.json(await postgresDividendsService.getReport());
}

export async function POST(request: Request) {
  const draft = await request.json().catch(() => null) as Partial<DividendDraft> | null;
  if (!draft || typeof draft.date !== "string" || typeof draft.account !== "string" || typeof draft.symbol !== "string" || typeof draft.amount !== "number") {
    return NextResponse.json({ error: "Invalid dividend payload." }, { status: 400 });
  }
  try {
    return NextResponse.json(await postgresDividendsService.create(draft as DividendDraft), { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not save dividend." }, { status: 400 });
  }
}
