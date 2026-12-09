import type { Metadata } from "next";
import type { ReactNode } from "react";
import { readAppConfig } from "@/lib/admin-config";
import "./globals.css";

export const metadata: Metadata = {
  title: "روبازی کلاب | Rubazi Club",
  description: "روبازی کلاب — پخش محرمانهٔ نقش‌های سناریوهای مافیا",
  applicationName: "روبازی کلاب",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/api/site-icon?v=5", sizes: "any" }],
    shortcut: [{ url: "/api/site-icon?v=5", sizes: "any" }],
    apple: [{ url: "/api/site-icon?v=5", sizes: "any" }],
  },
};

export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const config = await readAppConfig();
  const bodyStyle = config.siteBackgroundImage
    ? {
        backgroundImage: `linear-gradient(145deg, rgba(8,8,8,.84), rgba(8,8,8,.76)), url("${config.siteBackgroundImage}")`,
        backgroundSize: "cover, cover",
        backgroundPosition: "center, center",
        backgroundRepeat: "no-repeat, no-repeat",
        backgroundAttachment: "fixed, fixed",
      }
    : undefined;

  return (
    <html lang="fa" dir="rtl">
      <body style={bodyStyle}>{children}</body>
    </html>
  );
}
