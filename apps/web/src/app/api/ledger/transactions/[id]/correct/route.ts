import { NextResponse } from "next/server";
import type { ExpenseDraft, IncomeDraft, PaymentSource } from "@financial/contracts";
import { formsCatalogService } from "@/features/catalog/services/forms-catalog-service";
import { postgresLedgerService } from "@/features/ledger/services/postgres-ledger-service";

function validAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value !== 0;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid correction payload." }, { status: 400 });
  }
  const payload = body as { kind?: unknown; date?: unknown; amount?: unknown; source?: unknown; subcategory?: unknown; category?: unknown };
  const { id } = await context.params;
  try {
    if (
      payload.kind === "expense" && typeof payload.date === "string" &&
      typeof payload.subcategory === "string" && validAmount(payload.amount) &&
      typeof payload.source === "string" &&
      formsCatalogService.hasPaymentMethod(payload.source as PaymentSource) &&
      await formsCatalogService.hasSubcategory("expense", payload.subcategory)
    ) {
      await postgresLedgerService.correctExpense(id, {
        date: payload.date,
        subcategory: payload.subcategory,
        source: payload.source,
        amount: payload.amount,
      } satisfies ExpenseDraft);
      return NextResponse.json({ ok: true });
    }
    if (
      payload.kind === "income" && typeof payload.date === "string" &&
      typeof payload.category === "string" && validAmount(payload.amount) &&
      await formsCatalogService.hasIncomeCategory(payload.category)
    ) {
      await postgresLedgerService.correctIncome(id, {
        date: payload.date,
        category: payload.category,
        amount: payload.amount,
      } satisfies IncomeDraft);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Invalid correction payload." }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not correct transaction.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
