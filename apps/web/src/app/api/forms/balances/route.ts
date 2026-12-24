import { NextResponse } from "next/server";
import type { BalanceKind } from "@financial/contracts";
import { postgresFormsService } from "@/features/forms/services/postgres-forms-service";

function isBalanceKind(value: unknown): value is BalanceKind {
  return value === "cash" || value === "card";
}

export async function PATCH(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid balance payload." }, {
      status: 400,
    });
  }
  const payload = body as {
    kind?: unknown;
    name?: unknown;
    actual?: unknown;
    closedStatement?: unknown;
  };
  if (!isBalanceKind(payload.kind) || typeof payload.name !== "string") {
    return NextResponse.json({
      error: "Balance account was not found.",
    }, { status: 400 });
  }
  const kind = payload.kind;
  const name = payload.name;
  const validActual = typeof payload.actual === "number" &&
    Number.isFinite(payload.actual) && payload.actual >= 0;
  const validClosedStatement = kind === "card" &&
    typeof payload.closedStatement === "number" &&
    Number.isFinite(payload.closedStatement) && payload.closedStatement >= 0;
  if (
    !validActual && !validClosedStatement
  ) {
    return NextResponse.json({
      error: "Balance values must be non-negative numbers.",
    }, { status: 400 });
  }
  try {
    if (validClosedStatement) {
      return NextResponse.json(
        await postgresFormsService.updateClosedStatement(
          name,
          payload.closedStatement as number,
        ),
      );
    }
    return NextResponse.json(
      await postgresFormsService.updateActualBalance(
        kind,
        name,
        payload.actual as number,
      ),
    );
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "Could not update balance.";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
