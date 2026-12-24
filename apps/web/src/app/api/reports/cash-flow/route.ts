import { NextResponse } from "next/server";
import { postgresCashFlowReportService } from "@/features/reports/services/postgres-cash-flow-report-service";

function requiredDate(value: string | null, name: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`${name} date is required.`);
  return value;
}

export async function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  try {
    const from = requiredDate(search.get("from"), "From");
    const to = requiredDate(search.get("to"), "To");
    if (from > to) throw new Error("From date must be before To date.");
    return NextResponse.json(await postgresCashFlowReportService.getReport(from, to));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load cash flow report.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
