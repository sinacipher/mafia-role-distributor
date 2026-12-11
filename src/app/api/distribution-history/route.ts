import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { readAppConfig } from "@/lib/admin-config";
import {
  listDistributionHistoryRecords,
  saveDistributionHistoryRecord,
  validateDistributionHistorySubmission,
} from "@/lib/distribution-history";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      if (new URL(origin).origin !== new URL(request.url).origin) {
        return NextResponse.json({ error: "درخواست از مبدأ مجاز نیست." }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ error: "مبدأ درخواست معتبر نیست." }, { status: 403 });
    }
  }

  let input: unknown;
  try {
    const rawBody = await request.text();
    if (rawBody.length > 20_000) {
      return NextResponse.json({ error: "حجم اطلاعات بازی بیش از حد مجاز است." }, { status: 413 });
    }
    input = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "اطلاعات درخواست معتبر نیست." }, { status: 400 });
  }

  let config: Awaited<ReturnType<typeof readAppConfig>>;
  try {
    config = await readAppConfig();
  } catch (error) {
    const message = error instanceof Error ? error.message : "تنظیمات سناریو در دسترس نیست.";
    console.error("[distribution-history] Config read failed:", message);
    return NextResponse.json({ error: message }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  let record: ReturnType<typeof validateDistributionHistorySubmission>;
  try {
    record = validateDistributionHistorySubmission(input, config);
  } catch (error) {
    const message = error instanceof Error ? error.message : "اطلاعات بازی معتبر نیست.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  try {
    await saveDistributionHistoryRecord(record);
    return NextResponse.json({ ok: true, id: record.id }, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "ذخیره سابقه بازی انجام نشد.";
    console.error("[distribution-history] Cloud storage failed:", message);
    return NextResponse.json({ error: message }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function GET(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const cursor = new URL(request.url).searchParams.get("cursor") ?? undefined;
    if (cursor && cursor.length > 1000) {
      return NextResponse.json({ error: "نشانه صفحه معتبر نیست." }, { status: 400 });
    }
    const result = await listDistributionHistoryRecords(cursor);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "دریافت تاریخچه بازی‌ها انجام نشد.";
    console.error("[distribution-history] History read failed:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
