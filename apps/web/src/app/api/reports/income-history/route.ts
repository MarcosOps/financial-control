import { NextResponse } from "next/server";
import { postgresIncomeHistoryReportService } from "@/features/reports/services/postgres-income-history-report-service";

export async function GET() {
  try {
    return NextResponse.json(await postgresIncomeHistoryReportService.getReport());
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load income history.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
