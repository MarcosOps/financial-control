import { NextResponse } from "next/server";
import type { LedgerFilters } from "@financial/contracts";
import { postgresLedgerService } from "@/features/ledger/services/postgres-ledger-service";

function dateOrUndefined(value: string | null) {
  if (!value) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Invalid date filter.");
  return value;
}

function paidOrUndefined(value: string | null): LedgerFilters["paid"] {
  if (!value) return undefined;
  if (value !== "pg" && value !== "not_pg") throw new Error("Invalid payment status filter.");
  return value;
}

function amountOrUndefined(value: string | null) {
  if (!value) return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error("Invalid amount filter.");
  return parsed;
}

export async function GET(request: Request) {
  const search = new URL(request.url).searchParams;
  try {
    const filters: LedgerFilters = {
      from: dateOrUndefined(search.get("from")),
      to: dateOrUndefined(search.get("to")),
      category: search.get("category") || undefined,
      subcategory: search.get("subcategory") || undefined,
      source: search.get("source") || undefined,
      paid: paidOrUndefined(search.get("paid")),
      minAmount: amountOrUndefined(search.get("minAmount")),
      maxAmount: amountOrUndefined(search.get("maxAmount")),
    };
    return NextResponse.json(await postgresLedgerService.expenses(filters));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load expenses.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
