import { NextResponse } from "next/server";
import { postgresExpenseTimelineReportService } from "@/features/reports/services/postgres-expense-timeline-report-service";

function requiredDate(value: string | null, name: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`${name} must be a valid date.`);
  return value;
}

export async function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  try {
    const from = requiredDate(search.get("from"), "From");
    const to = requiredDate(search.get("to"), "To");
    if (from > to) throw new Error("From date must be before To date.");
    return NextResponse.json(await postgresExpenseTimelineReportService.getReport({
      from,
      to,
      categories: search.getAll("category"),
      subcategory: search.get("subcategory") || undefined,
    }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load monthly expenses.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
