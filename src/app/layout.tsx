import type { Metadata } from "next";
import type { ReactNode } from "react";
import Image from "next/image";
import { readAppConfig } from "@/lib/admin-config";
import PwaRegister from "@/components/pwa-register";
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
              sizes="(max-width: 600px) 420px, 100vw"
              quality={42}
              loading="lazy"
              fetchPriority="low"
            />
          </div>
        )}
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
