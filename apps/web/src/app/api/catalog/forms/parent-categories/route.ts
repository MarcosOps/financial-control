import { NextResponse } from "next/server";
import type { CategoryKind } from "@financial/contracts";
import { formsCatalogService } from "@/features/catalog/services/forms-catalog-service";

function isCategoryKind(value: unknown): value is CategoryKind {
  return value === "expense" || value === "income";
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const payload = body as { kind?: unknown; label?: unknown };
  if (
    !payload || typeof payload !== "object" ||
    !isCategoryKind(payload.kind) || typeof payload.label !== "string"
  ) {
    return NextResponse.json({ error: "Invalid category payload." }, { status: 400 });
  }
  try {
    return NextResponse.json(
      await formsCatalogService.addParentCategory(payload.kind, payload.label),
      { status: 201 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create category.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const payload = body as { kind?: unknown; value?: unknown; label?: unknown };
  if (
    !payload || typeof payload !== "object" ||
    !isCategoryKind(payload.kind) || typeof payload.value !== "string" || typeof payload.label !== "string"
  ) {
    return NextResponse.json({ error: "Invalid category rename." }, { status: 400 });
  }
  try {
    return NextResponse.json(
      await formsCatalogService.renameParentCategory(payload.kind, payload.value, payload.label),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not rename category.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind");
  const value = url.searchParams.get("value");
  if (!isCategoryKind(kind) || !value) {
    return NextResponse.json({ error: "Invalid category reference." }, { status: 400 });
  }
  try {
    return NextResponse.json(
      await formsCatalogService.removeParentCategory(kind, value),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not remove category.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
