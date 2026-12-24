import { NextResponse } from "next/server";
import type { CashTransferDraft } from "@financial/contracts";
import { postgresCashTransferService } from "@/features/transfers/services/postgres-cash-transfer-service";

export async function GET() {
  return NextResponse.json(await postgresCashTransferService.getSnapshot());
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const draft = body as Partial<CashTransferDraft> | null;
  if (!draft || typeof draft.from !== "string" || typeof draft.to !== "string" || typeof draft.date !== "string" || typeof draft.amount !== "number") {
    return NextResponse.json({ error: "Invalid transfer payload." }, { status: 400 });
  }
  try {
    return NextResponse.json(await postgresCashTransferService.create(draft as CashTransferDraft), { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create transfer.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
