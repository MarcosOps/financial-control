import { NextResponse } from "next/server";
import type { GroupRrspUpdateDraft } from "@financial/contracts";
import { postgresGroupRrspService } from "@/features/investments/services/postgres-group-rrsp-service";

export async function GET() {
  return NextResponse.json(await postgresGroupRrspService.getReport());
}

export async function POST(request: Request) {
  const draft = await request.json().catch(() => null) as Partial<GroupRrspUpdateDraft> | null;
  if (!draft || typeof draft.date !== "string" || typeof draft.totalPurchased !== "number" || typeof draft.investmentReturn !== "number") {
    return NextResponse.json({ error: "Invalid Group RRSP update." }, { status: 400 });
  }
  try {
    return NextResponse.json(await postgresGroupRrspService.createUpdate(draft as GroupRrspUpdateDraft), { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not save Group RRSP update." }, { status: 400 });
  }
}
