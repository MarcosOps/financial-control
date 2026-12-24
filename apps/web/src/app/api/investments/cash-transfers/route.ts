import { NextResponse } from "next/server";
import type { InvestmentCashTransferDraft } from "@financial/contracts";
import { postgresInvestmentCashTransferService } from "@/features/transfers/services/postgres-investment-cash-transfer-service";

export async function POST(request: Request) {
  const draft = await request.json().catch(() => null) as Partial<InvestmentCashTransferDraft> | null;
  if (!draft || typeof draft.account !== "string" || typeof draft.date !== "string"
    || typeof draft.amount !== "number" || typeof draft.realizationKind !== "string") {
    return NextResponse.json({ error: "Invalid investment transfer payload." }, { status: 400 });
  }
  try {
    return NextResponse.json(await postgresInvestmentCashTransferService.create(draft as InvestmentCashTransferDraft), { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not record investment transfer." }, { status: 400 });
  }
}
