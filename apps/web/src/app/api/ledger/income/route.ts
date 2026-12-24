import { NextResponse } from "next/server";
import type { LedgerFilters } from "@financial/contracts";
import { postgresLedgerService } from "@/features/ledger/services/postgres-ledger-service";

function dateOrUndefined(value: string | null) {
  if (!value) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Invalid date filter.");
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
      minAmount: amountOrUndefined(search.get("minAmount")),
      maxAmount: amountOrUndefined(search.get("maxAmount")),
    };
    return NextResponse.json(await postgresLedgerService.income(filters));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load income.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
