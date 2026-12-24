import { NextResponse } from "next/server";
import { postgresDashboardService } from "@/features/dashboard/services/postgres-dashboard-service";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await postgresDashboardService.getReport());
}
