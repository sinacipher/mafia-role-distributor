import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import {
  deleteOldRoleImage,
  readAppConfig,
  validateAppConfig,
  writeAppConfig,
} from "@/lib/admin-config";
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_MAX_AGE,
  createAdminSession,
  isAdminAuthenticated,
  passwordMatches,
} from "@/lib/admin-auth";
import { getRoleImageKey } from "@/lib/scenarios";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ action: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
  const { action } = await params;
  if (action !== "config") return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!(await isAdminAuthenticated())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ config: await readAppConfig() }, { headers: { "Cache-Control": "no-store" } });
}

export async function PUT(request: Request, { params }: RouteContext) {
  const { action } = await params;
  if (action !== "config") return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!(await isAdminAuthenticated())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await request.json();
    const config = await writeAppConfig(body.config);
    return NextResponse.json({ ok: true, config });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "ذخیره انجام نشد." }, { status: 400 });
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  const { action } = await params;

  if (action === "login") {
    if (!process.env.ADMIN_PASSWORD) {
      return NextResponse.json({ error: "رمز مدیریت روی سرور تنظیم نشده است." }, { status: 503 });
    }
    let body: { password?: unknown };
    try { body = await request.json(); } catch { return NextResponse.json({ error: "درخواست نامعتبر است." }, { status: 400 }); }
    if (typeof body.password !== "string" || !passwordMatches(body.password)) {
      return NextResponse.json({ error: "رمز عبور نادرست است." }, { status: 401 });
    }
    const response = NextResponse.json({ ok: true });
    response.cookies.set(ADMIN_COOKIE, createAdminSession(), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      path: "/",
      maxAge: ADMIN_SESSION_MAX_AGE,
    });
    return response;
  }

  if (action === "logout") {
    const response = NextResponse.json({ ok: true });
    response.cookies.set(ADMIN_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 0 });
    return response;
  }

  if (action === "upload") {
    if (!(await isAdminAuthenticated())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    try {
      const form = await request.formData();
      const key = form.get("key");
      const file = form.get("file");
      if (typeof key !== "string" || !(file instanceof File)) {
        return NextResponse.json({ error: "نقش یا فایل انتخاب نشده است." }, { status: 400 });
      }
      if (file.type !== "image/png") {
        return NextResponse.json({ error: "فقط فایل PNG پذیرفته می‌شود." }, { status: 400 });
      }
      if (file.size < 1 || file.size > 4 * 1024 * 1024) {
        return NextResponse.json({ error: "حجم تصویر باید کمتر از ۴ مگابایت باشد." }, { status: 400 });
      }

      const config = await readAppConfig();
      const validKeys = new Set(config.scenarios.flatMap((scenario) => scenario.roles.map(getRoleImageKey)));
      if (!validKeys.has(key)) return NextResponse.json({ error: "نقش انتخاب‌شده دیگر وجود ندارد." }, { status: 400 });

      const oldUrl = config.roleImages[key];
      const digest = createHash("sha256").update(key).digest("hex").slice(0, 20);
      const blob = await put(`role-images/${digest}.png`, file, {
        access: "public",
        addRandomSuffix: true,
        contentType: "image/png",
        cacheControlMaxAge: 31536000,
      });
      try {
        config.roleImages[key] = blob.url;
        const saved = await writeAppConfig(config);
        await deleteOldRoleImage(oldUrl);
        return NextResponse.json({ ok: true, config: saved, url: blob.url });
      } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : "ثبت تصویر انجام نشد." }, { status: 500 });
      }
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "بارگذاری تصویر انجام نشد." }, { status: 400 });
    }
  }

  return NextResponse.json({ error: "Not found" }, { status: 404 });
}

export async function DELETE(request: Request, { params }: RouteContext) {
  const { action } = await params;
  if (action !== "upload") return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!(await isAdminAuthenticated())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const key = new URL(request.url).searchParams.get("key");
  if (!key) return NextResponse.json({ error: "نقش انتخاب نشده است." }, { status: 400 });
  const config = await readAppConfig();
  const validKeys = new Set(config.scenarios.flatMap((scenario) => scenario.roles.map(getRoleImageKey)));
  if (!validKeys.has(key)) return NextResponse.json({ error: "نقش انتخاب‌شده دیگر وجود ندارد." }, { status: 400 });
  const oldUrl = config.roleImages[key];
  delete config.roleImages[key];
  try {
    const saved = await writeAppConfig(config);
    await deleteOldRoleImage(oldUrl);
    return NextResponse.json({ ok: true, config: saved });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "حذف تصویر انجام نشد." }, { status: 400 });
  }
}