import { NextResponse } from "next/server";
import { postgresCashTransferService } from "@/features/transfers/services/postgres-cash-transfer-service";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    return NextResponse.json(await postgresCashTransferService.voidManual(id));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not void transfer.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
