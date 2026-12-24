import { NextResponse } from "next/server";
import { postgresTfsaPortfolioService } from "@/features/investments/services/postgres-non-registered-portfolio-service";

export async function POST() {
  try { return NextResponse.json(await postgresTfsaPortfolioService.refreshQuotes()); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Could not refresh TFSA prices." }, { status: 400 }); }
}
