import { NextResponse } from "next/server";
import { formsCatalogService } from "@/features/catalog/services/forms-catalog-service";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await formsCatalogService.getCatalog());
}
