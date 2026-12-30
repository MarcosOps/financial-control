import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { postgresPortfolioService } from "@/features/investments/services/postgres-non-registered-portfolio-service";

type SnapshotRequest = {
  mode?: unknown;
  snapshotDate?: unknown;
};

function authorized(value: string | null) {
  const expected = process.env.SNAPSHOT_JOB_TOKEN;
  if (!expected || !value) return false;
  const actualBuffer = Buffer.from(value);
  const expectedBuffer = Buffer.from(expected);
  return actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer);
}

function validDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export async function POST(request: Request) {
  if (!authorized(request.headers.get("x-financial-control-snapshot-token"))) {
    return NextResponse.json({ error: "Snapshot job is not authorized." }, { status: 401 });
  }

  const body = await request.json().catch(() => null) as SnapshotRequest | null;
  if (!body || !validDate(body.snapshotDate) || (body.mode !== "close" && body.mode !== "recover")) {
    return NextResponse.json({ error: "Expected a valid snapshot date and mode." }, { status: 400 });
  }

  try {
    const accounts = await postgresPortfolioService.captureMonthEnd(body.snapshotDate, body.mode);
    return NextResponse.json({ mode: body.mode, snapshotDate: body.snapshotDate, accounts });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not capture investment snapshots." }, { status: 400 });
  }
}
