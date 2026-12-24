import { NextResponse } from "next/server";
import { postgresBudgetReportService } from "@/features/reports/services/postgres-budget-report-service";

function monthOrThrow(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw new Error("Month must use YYYY-MM.");
  return value;
}

export async function GET(request: Request) {
  try {
    const month = monthOrThrow(new URL(request.url).searchParams.get("month"));
    return NextResponse.json(await postgresBudgetReportService.getReport(month));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load budget report.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PUT(request: Request) {
  try {
    const payload = await request.json().catch(() => null) as { year?: unknown; category?: unknown; amount?: unknown } | null;
    if (typeof payload?.year !== "number" || !Number.isInteger(payload.year) || payload.year < 2000 || payload.year > 2100) throw new Error("Budget year is required.");
    if (typeof payload?.category !== "string" || !payload.category.trim()) throw new Error("Category is required.");
    if (typeof payload?.amount !== "number" || !Number.isFinite(payload.amount) || payload.amount < 0) throw new Error("Budget target must be a non-negative number.");
    await postgresBudgetReportService.saveAnnualTarget(payload.year, payload.category, payload.amount);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save budget target.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
