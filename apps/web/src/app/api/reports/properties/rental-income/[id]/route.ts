import { NextResponse } from "next/server";
import { postgresPropertiesReportService } from "@/features/reports/services/postgres-properties-report-service";

function requiredDate(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Received date must be valid.");
  return value;
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await request.json() as { propertyCode?: unknown; date?: unknown; amount?: unknown; description?: unknown };
    if (typeof body.propertyCode !== "string" || !body.propertyCode) throw new Error("Property is required.");
    if (typeof body.amount !== "number") throw new Error("Rental income amount is required.");
    if (body.description !== undefined && typeof body.description !== "string") throw new Error("Description must be text.");
    await postgresPropertiesReportService.correctRentalIncome(id, { propertyCode: body.propertyCode, date: requiredDate(body.date), amount: body.amount, description: body.description });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not correct property rental income.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await postgresPropertiesReportService.voidRentalIncome(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not delete property rental income.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
