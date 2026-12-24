import { NextResponse } from "next/server";
import { postgresNonRegisteredPortfolioService } from "@/features/investments/services/postgres-non-registered-portfolio-service";

export async function POST() {
  try { return NextResponse.json(await postgresNonRegisteredPortfolioService.refreshQuotes()); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not refresh prices." }, { status: 400 }); }
}
