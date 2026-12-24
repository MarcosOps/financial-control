import { NextResponse } from "next/server";
import { postgresDividendsService } from "@/features/investments/services/postgres-dividends-service";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  try {
    await postgresDividendsService.void(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not delete dividend." }, { status: 400 });
  }
}
