import { NextResponse } from "next/server";
import { readAppConfig } from "@/lib/admin-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const config = await readAppConfig();
  return NextResponse.json({
    scenarios: config.scenarios.filter((scenario) => scenario.enabled !== false),
    roleImages: config.roleImages,
  }, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}