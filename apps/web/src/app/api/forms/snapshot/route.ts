import { NextResponse } from "next/server";
import { postgresFormsService } from "@/features/forms/services/postgres-forms-service";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await postgresFormsService.getSnapshot());
}
