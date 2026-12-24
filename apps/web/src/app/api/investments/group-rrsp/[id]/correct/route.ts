import { NextResponse } from "next/server";
import type { GroupRrspUpdateDraft } from "@financial/contracts";
import { postgresGroupRrspService } from "@/features/investments/services/postgres-group-rrsp-service";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const draft = await request.json().catch(() => null) as Partial<GroupRrspUpdateDraft> | null;
  if (!draft || typeof draft.date !== "string" || typeof draft.totalPurchased !== "number" || typeof draft.investmentReturn !== "number") {
    return NextResponse.json({ error: "Invalid Group RRSP correction." }, { status: 400 });
  }
  try {
    const { id } = await params;
    return NextResponse.json(await postgresGroupRrspService.correct(id, draft as GroupRrspUpdateDraft));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not correct Group RRSP entry." }, { status: 400 });
  }
}
