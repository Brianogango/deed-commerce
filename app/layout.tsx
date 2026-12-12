import type { Metadata, Viewport } from "next";
import { preload } from "react-dom";

import { site } from "@/lib/site";

import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: "Deed Technologies · Tested renewed laptops and office IT in Nairobi",
    template: "%s · Deed Technologies",
  },
  description: site.description,
  applicationName: site.name,
  openGraph: {
    type: "website",
    siteName: site.name,
    locale: "en_KE",
    images: [{ url: "/brand/og.png", width: 1200, height: 630, alt: "Deed Technologies" }],
  },
  twitter: { card: "summary_large_image" },
  // Staging and previews stay out of search engines until launch (§19, item 3).
  robots: site.indexable ? { index: true, follow: true } : { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#20164D",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // The one text font, fetched with the page rather than after the stylesheet asks for it. Through React's
  // preload() it's listed once; a <link> written in <head> was sent twice.
  preload("/fonts/source-sans-3-latin.woff2", { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  return (
    <html lang="en-KE">
      {/* Store pages add their header, footer and language in app/[lang]/layout.tsx; the business portal has its own. */}
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
