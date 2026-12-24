import { NextResponse } from "next/server";
import { parseCardCsv } from "@/features/reconciliation/domain/card-csv";
import { postgresReconciliationService } from "@/features/reconciliation/services/postgres-reconciliation-service";

export async function GET(request: Request) {
  const source = new URL(request.url).searchParams.get("source")?.trim();
  if (!source) return NextResponse.json({ error: "Payment source is required." }, { status: 400 });
  try {
    return NextResponse.json({ batch: await postgresReconciliationService.latest(source) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load reconciliation import.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const source = String(form.get("source") ?? "").trim();
    const file = form.get("file");
    if (!source) throw new Error("Payment source is required.");
    if (!(file instanceof File) || file.size === 0) throw new Error("Choose a non-empty CSV file.");
    if (file.size > 1_000_000) throw new Error("CSV is limited to 1 MB per import.");
    const lines = parseCardCsv(await file.text());
    const batch = await postgresReconciliationService.importCsv(file.name, source, lines);
    return NextResponse.json({ batch }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not import CSV.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
