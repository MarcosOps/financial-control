import { NextResponse } from "next/server";
import { postgresCashTransferService } from "@/features/transfers/services/postgres-cash-transfer-service";

export async function GET() {
  return NextResponse.json({ transfers: await postgresCashTransferService.history() });
}
