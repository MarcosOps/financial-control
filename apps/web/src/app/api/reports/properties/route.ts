import { NextResponse } from "next/server";
import { postgresPropertiesReportService } from "@/features/reports/services/postgres-properties-report-service";

function requiredDate(value: string | null, name: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`${name} must be a valid date.`);
  return value;
}

export async function GET(request: Request) {
  try {
    const query = new URL(request.url).searchParams;
    const from = requiredDate(query.get("from"), "From");
    const to = requiredDate(query.get("to"), "To");
    if (from > to) throw new Error("From date must be before To date.");
    return NextResponse.json(await postgresPropertiesReportService.getReport({ from, to }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load the properties report.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json() as { propertyCode?: unknown; date?: unknown; value?: unknown; purchaseValue?: unknown };
    if (typeof body.propertyCode !== "string" || !body.propertyCode) throw new Error("Property is required.");
    const date = requiredDate(typeof body.date === "string" ? body.date : null, "Valuation date");
    if (typeof body.value !== "number") throw new Error("Property value is required.");
    if (typeof body.purchaseValue !== "number") throw new Error("Purchase value is required.");
    await postgresPropertiesReportService.savePosition({ propertyCode: body.propertyCode, date, value: body.value, purchaseValue: body.purchaseValue });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save property valuation.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as { propertyCode?: unknown; date?: unknown; amount?: unknown; description?: unknown };
    if (typeof body.propertyCode !== "string" || !body.propertyCode) throw new Error("Property is required.");
    const date = requiredDate(typeof body.date === "string" ? body.date : null, "Received date");
    if (typeof body.amount !== "number") throw new Error("Rental income amount is required.");
    if (body.description !== undefined && typeof body.description !== "string") throw new Error("Description must be text.");
    await postgresPropertiesReportService.createRentalIncome({ propertyCode: body.propertyCode, date, amount: body.amount, description: body.description });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save property rental income.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
