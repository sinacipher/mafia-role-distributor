import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "روبازی کلاب | Rubazi Club",
  description: "روبازی کلاب — پخش محرمانهٔ نقش‌های سناریوهای مافیا",
  applicationName: "روبازی کلاب",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml", sizes: "any" }],
    shortcut: ["/fox-icon.svg"],
  },
      { url: "/fox-icon.png", sizes: "192x192", type: "image/png" },
    ],
    shortcut: ["/fox-icon.png"],
    apple: [{ url: "/fox-icon.png", sizes: "192x192", type: "image/png" }],
  },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="fa" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
