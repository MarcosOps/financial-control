import { NextResponse } from "next/server";
import { postgresInvestmentCapitalService } from "@/features/investments/services/postgres-investment-capital-service";

export async function GET() {
  return NextResponse.json({ balances: await postgresInvestmentCapitalService.tradeBalances() });
}
