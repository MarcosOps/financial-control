import { NextResponse } from "next/server";
import { postgresExpenseReportService } from "@/features/reports/services/postgres-expense-report-service";

function dateOrUndefined(value: string | null) {
  if (!value) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Invalid date filter.");
  return value;
}

export async function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  try {
    const from = dateOrUndefined(search.get("from"));
    const to = dateOrUndefined(search.get("to"));
    if (from && to && from > to) throw new Error("From date must be before To date.");
    return NextResponse.json(await postgresExpenseReportService.getReport(from, to));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load expense report.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
