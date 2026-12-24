import { NextResponse } from "next/server";
import { postgresGroupRrspService } from "@/features/investments/services/postgres-group-rrsp-service";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await postgresGroupRrspService.void(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not delete Group RRSP entry." }, { status: 400 });
  }
}
