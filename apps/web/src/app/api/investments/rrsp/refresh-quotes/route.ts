import { NextResponse } from "next/server";
import { postgresRrspWealthsimplePortfolioService } from "@/features/investments/services/postgres-non-registered-portfolio-service";

export async function POST() {
  try { return NextResponse.json(await postgresRrspWealthsimplePortfolioService.refreshQuotes()); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not refresh RRSP prices." }, { status: 400 }); }
}
