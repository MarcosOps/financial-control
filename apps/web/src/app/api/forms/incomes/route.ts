import { NextResponse } from "next/server";
import type { IncomeDraft } from "@financial/contracts";
import { formsCatalogService } from "@/features/catalog/services/forms-catalog-service";
import { postgresFormsService } from "@/features/forms/services/postgres-forms-service";

async function isIncomeDraft(value: unknown): Promise<boolean> {
  if (!value || typeof value !== "object") return false;
  const draft = value as Partial<IncomeDraft>;
  return (
    typeof draft.date === "string" &&
    await formsCatalogService.hasIncomeCategory(draft.category) &&
    typeof draft.amount === "number" &&
    Number.isFinite(draft.amount) &&
    draft.amount !== 0
  );
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (!(await isIncomeDraft(body))) {
    return NextResponse.json({ error: "Invalid income payload." }, {
      status: 400,
    });
  }
  const entry = await postgresFormsService.addIncome(body as IncomeDraft);
  return NextResponse.json(
    { entry, snapshot: await postgresFormsService.getSnapshot() },
    { status: 201 },
  );
}
