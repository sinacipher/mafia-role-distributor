import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "روبازی کلاب | Rubazi Club",
  description: "روبازی کلاب — پخش محرمانهٔ نقش‌های سناریوهای مافیا",
  applicationName: "روبازی کلاب",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/fox-icon.svg", type: "image/svg+xml", sizes: "512x512" }],
    shortcut: ["/fox-icon.svg"],
    apple: [{ url: "/fox-icon.svg", type: "image/svg+xml", sizes: "512x512" }],
  },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="fa" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
