import { NextResponse } from "next/server";
import { postgresBalanceOfYearsReportService } from "@/features/reports/services/postgres-balance-of-years-report-service";

export async function GET() {
  try {
    return NextResponse.json(await postgresBalanceOfYearsReportService.getReport());
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load Balance of Years report.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
