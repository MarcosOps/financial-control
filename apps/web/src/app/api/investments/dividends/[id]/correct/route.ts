import { NextResponse } from "next/server";
import type { DividendDraft } from "@financial/contracts";
import { postgresDividendsService } from "@/features/investments/services/postgres-dividends-service";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const draft = await request.json().catch(() => null) as Partial<DividendDraft> | null;
  if (!draft || typeof draft.date !== "string" || typeof draft.account !== "string" || typeof draft.symbol !== "string" || typeof draft.amount !== "number") {
    return NextResponse.json({ error: "Invalid dividend correction payload." }, { status: 400 });
  }
  try {
    return NextResponse.json(await postgresDividendsService.correct(id, draft as DividendDraft));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not correct dividend." }, { status: 400 });
  }
}
