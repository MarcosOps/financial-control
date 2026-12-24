import { NextResponse } from "next/server";
import type { CategoryKind } from "@financial/contracts";
import { formsCatalogService } from "@/features/catalog/services/forms-catalog-service";

function isCategoryKind(value: unknown): value is CategoryKind {
  return value === "expense" || value === "income";
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid category payload." }, {
      status: 400,
    });
  }
  const payload = body as {
    kind?: unknown;
    label?: unknown;
    parentValue?: unknown;
  };
  if (
    !isCategoryKind(payload.kind) ||
    typeof payload.label !== "string" ||
    typeof payload.parentValue !== "string"
  ) {
    return NextResponse.json({ error: "Invalid category payload." }, {
      status: 400,
    });
  }
  try {
    return NextResponse.json(
      await formsCatalogService.addSubcategory(
        payload.kind,
        payload.label,
        payload.parentValue,
      ),
      { status: 201 },
    );
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "Could not create subcategory.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const payload = body as {
    kind?: unknown;
    value?: unknown;
    parentValue?: unknown;
    label?: unknown;
  };
  if (
    !payload || typeof payload !== "object" ||
    !isCategoryKind(payload.kind) ||
    typeof payload.value !== "string"
  ) {
    return NextResponse.json({ error: "Invalid subcategory update." }, {
      status: 400,
    });
  }
  try {
    if (typeof payload.label === "string") {
      return NextResponse.json(
        await formsCatalogService.renameSubcategory(payload.kind, payload.value, payload.label),
      );
    }
    if (typeof payload.parentValue !== "string") {
      return NextResponse.json({ error: "Invalid subcategory move." }, { status: 400 });
    }
    return NextResponse.json(
      await formsCatalogService.moveSubcategory(
        payload.kind,
        payload.value,
        payload.parentValue,
      ),
    );
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "Could not update subcategory.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  const url = new URL(request.url);
  const kind = url.searchParams.get("kind");
  const value = url.searchParams.get("value");
  if (!isCategoryKind(kind) || !value) {
    return NextResponse.json({ error: "Invalid category reference." }, {
      status: 400,
    });
  }
  try {
    return NextResponse.json(
      await formsCatalogService.removeSubcategory(kind, value),
    );
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "Could not remove category.";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
