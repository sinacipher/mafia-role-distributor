import { readAppConfig } from "@/lib/admin-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  const config = await readAppConfig();
  const source = config.siteBannerImage;
  const imageResponse = source
    ? await fetch(source, { cache: "no-store" }).catch(() => null)
    : await fetch(new URL("/fox-icon.png", request.url), { cache: "no-store" }).catch(() => null);

  if (!imageResponse?.ok || !imageResponse.body) {
    return new Response("Icon unavailable", { status: 404 });
  }

  const contentType = imageResponse.headers.get("content-type") || "image/png";
  if (!contentType.startsWith("image/")) {
    return new Response("Invalid icon content", { status: 502 });
  }

  return new Response(imageResponse.body, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
