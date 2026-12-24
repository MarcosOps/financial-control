import { NextResponse } from "next/server";
import { postgresIncomeAnalyticReportService } from "@/features/reports/services/postgres-income-analytic-report-service";

export async function GET(request: Request) {
  try {
    const year = Number(new URL(request.url).searchParams.get("year"));
    if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new Error("Year is required.");
    return NextResponse.json(await postgresIncomeAnalyticReportService.getReport(year));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load income analytic report.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
