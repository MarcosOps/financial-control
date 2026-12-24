import { NextResponse } from "next/server";
import type { ExpenseDraft, PaymentSource } from "@financial/contracts";
import { formsCatalogService } from "@/features/catalog/services/forms-catalog-service";
import { postgresFormsService } from "@/features/forms/services/postgres-forms-service";

async function isExpenseDraft(value: unknown): Promise<boolean> {
  if (!value || typeof value !== "object") return false;
  const draft = value as Partial<ExpenseDraft>;
  return (
    typeof draft.date === "string" &&
    await formsCatalogService.hasSubcategory("expense", draft.subcategory) &&
    typeof draft.amount === "number" &&
    Number.isFinite(draft.amount) &&
    draft.amount !== 0 &&
    typeof draft.source === "string" &&
    formsCatalogService.hasPaymentMethod(draft.source as PaymentSource)
  );
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (!(await isExpenseDraft(body))) {
    return NextResponse.json({ error: "Invalid expense payload." }, {
      status: 400,
    });
  }
  const entry = await postgresFormsService.addExpense(body as ExpenseDraft);
  return NextResponse.json(
    { entry, snapshot: await postgresFormsService.getSnapshot() },
    { status: 201 },
  );
}
