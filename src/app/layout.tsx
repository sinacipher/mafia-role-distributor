import type { Metadata } from "next";
import type { ReactNode } from "react";
import Image from "next/image";
import { shouldSkipImageOptimization } from "@/lib/image-optimization";
import { readAppConfig } from "@/lib/admin-config";
import "./globals.css";

export const metadata: Metadata = {
  title: "روبازی کلاب | Rubazi Club",
  description: "روبازی کلاب — پخش محرمانهٔ نقش‌های سناریوهای مافیا",
  applicationName: "روبازی کلاب",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/fox-icon.png", sizes: "192x192", type: "image/png" }],
    shortcut: [{ url: "/fox-icon.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/fox-icon.png", sizes: "192x192", type: "image/png" }],
  },
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const config = await readAppConfig();
  return (
    <html lang="fa" dir="rtl">
      <body>
        {config.siteBackgroundImage && (
          <div className="site-background-layer" aria-hidden="true">
            <Image
              src={config.siteBackgroundImage}
              alt=""
              fill
              sizes="100vw"
              unoptimized={shouldSkipImageOptimization(config.siteBackgroundImage)}
              quality={48}
            />
          </div>
        )}
        {children}
      </body>
    </html>
  );
}
