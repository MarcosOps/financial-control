import { NextResponse } from "next/server";
import { postgresCryptoPortfolioService } from "@/features/investments/services/postgres-non-registered-portfolio-service";

export async function POST() {
  try { return NextResponse.json(await postgresCryptoPortfolioService.refreshQuotes()); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not refresh Crypto prices." }, { status: 400 }); }
}
