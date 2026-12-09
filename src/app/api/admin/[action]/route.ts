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
        return NextResponse.json({ error: "فایل یا بخش موردنظر انتخاب نشده است." }, { status: 400 });
      }
      if (file.size < 1 || file.size > 4 * 1024 * 1024) {
        return NextResponse.json({ error: "حجم تصویر باید حداکثر ۴ مگابایت باشد." }, { status: 400 });
      }
      const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
      const isPng =
        header.length >= 8 &&
        header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47 &&
        header[4] === 0x0d && header[5] === 0x0a && header[6] === 0x1a && header[7] === 0x0a;
      const isWebp =
        header.length >= 12 &&
        header[0] === 0x52 && header[1] === 0x49 && header[2] === 0x46 && header[3] === 0x46 &&
        header[8] === 0x57 && header[9] === 0x45 && header[10] === 0x42 && header[11] === 0x50;
      if (!isPng && !isWebp) {
        return NextResponse.json({ error: "فقط فایل تصویری معتبر با فرمت PNG یا WEBP پذیرفته می‌شود." }, { status: 400 });
      }
      const imageExtension = isWebp ? "webp" : "png";
      const imageContentType = isWebp ? "image/webp" : "image/png";
      const isBrandingKey =
        key === "hiddenRoleBackgroundImage" ||
        key === "siteBannerImage" ||
        key === "siteBackgroundImage";
      const isScenarioImageKey = key.startsWith("scenarioImage:");
      const scenarioImageId = isScenarioImageKey ? key.slice("scenarioImage:".length) : "";
      const config = await readAppConfig();
      const validScenarioImage = isScenarioImageKey &&
        config.scenarios.some((scenario) => scenario.id === scenarioImageId);
      const validRoleKeys = new Set(config.scenarios.flatMap((scenario) => scenario.roles.map(getRoleImageKey)));
      if (!isBrandingKey && !validScenarioImage && !validRoleKeys.has(key)) {
        return NextResponse.json({ error: "بخش انتخاب‌شده معتبر نیست." }, { status: 400 });
      }
      const oldUrl = isBrandingKey
        ? config[key as "hiddenRoleBackgroundImage" | "siteBannerImage" | "siteBackgroundImage"]
        : validScenarioImage
          ? config.scenarioImages[scenarioImageId]
          : config.roleImages[key];
      const digest = createHash("sha256").update(key).digest("hex").slice(0, 20);
      const blobPath = isBrandingKey
        ? `branding/${key === "hiddenRoleBackgroundImage" ? "hidden-role-background" : key === "siteBannerImage" ? "site-banner" : "site-background"}.${imageExtension}`
        : validScenarioImage
          ? `scenario-cards/${digest}.${imageExtension}`
          : `role-images/${digest}.${imageExtension}`;
      const blob = await put(blobPath, file, {
        access: "public",
        addRandomSuffix: true,
        contentType: imageContentType,
        cacheControlMaxAge: 31536000,
      });
      try {
        if (key === "hiddenRoleBackgroundImage") config.hiddenRoleBackgroundImage = blob.url;
        else if (key === "siteBannerImage") config.siteBannerImage = blob.url;
        else if (key === "siteBackgroundImage") config.siteBackgroundImage = blob.url;
        else if (validScenarioImage) config.scenarioImages[scenarioImageId] = blob.url;
        else config.roleImages[key] = blob.url;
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
  if (!key) return NextResponse.json({ error: "بخش موردنظر انتخاب نشده است." }, { status: 400 });
  const config = await readAppConfig();
  const isBrandingKey =
    key === "hiddenRoleBackgroundImage" ||
    key === "siteBannerImage" ||
    key === "siteBackgroundImage";
  const isScenarioImageKey = key.startsWith("scenarioImage:");
  const scenarioImageId = isScenarioImageKey ? key.slice("scenarioImage:".length) : "";
  const validScenarioImage = isScenarioImageKey &&
    config.scenarios.some((scenario) => scenario.id === scenarioImageId);
  const validRoleKeys = new Set(config.scenarios.flatMap((scenario) => scenario.roles.map(getRoleImageKey)));
  if (!isBrandingKey && !validScenarioImage && !validRoleKeys.has(key)) {
    return NextResponse.json({ error: "بخش انتخاب‌شده معتبر نیست." }, { status: 400 });
  }
  const oldUrl = isBrandingKey
    ? config[key as "hiddenRoleBackgroundImage" | "siteBannerImage" | "siteBackgroundImage"]
    : validScenarioImage
      ? config.scenarioImages[scenarioImageId]
      : config.roleImages[key];
  if (key === "hiddenRoleBackgroundImage") delete config.hiddenRoleBackgroundImage;
  else if (key === "siteBannerImage") delete config.siteBannerImage;
  else if (key === "siteBackgroundImage") delete config.siteBackgroundImage;
  else if (validScenarioImage) delete config.scenarioImages[scenarioImageId];
  else delete config.roleImages[key];
  try {
    const saved = await writeAppConfig(config);
    await deleteOldRoleImage(oldUrl);
    return NextResponse.json({ ok: true, config: saved });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "حذف تصویر انجام نشد." }, { status: 400 });
  }
}
