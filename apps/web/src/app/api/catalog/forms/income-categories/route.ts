import { NextResponse } from "next/server";
import { formsCatalogService } from "@/features/catalog/services/forms-catalog-service";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const payload = body as { label?: unknown };
  if (!payload || typeof payload !== "object" || typeof payload.label !== "string") {
    return NextResponse.json({ error: "Invalid income category payload." }, { status: 400 });
  }
  try {
    return NextResponse.json(
      await formsCatalogService.addIncomeCategory(payload.label),
      { status: 201 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create income category.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const payload = body as { value?: unknown; label?: unknown };
  if (!payload || typeof payload !== "object" || typeof payload.value !== "string" || typeof payload.label !== "string") {
    return NextResponse.json({ error: "Invalid income category rename." }, { status: 400 });
  }
  try {
    return NextResponse.json(await formsCatalogService.renameIncomeCategory(payload.value, payload.label));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not rename income category.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const value = new URL(request.url).searchParams.get("value");
  if (!value) {
    return NextResponse.json({ error: "Invalid income category reference." }, { status: 400 });
  }
  try {
    return NextResponse.json(await formsCatalogService.removeIncomeCategory(value));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not remove income category.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
