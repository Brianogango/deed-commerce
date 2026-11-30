import type { Metadata, Viewport } from "next";

import { CompareBar } from "@/components/compare/CompareBar";
import { JsonLd } from "@/components/JsonLd";
import { SiteFooter, SiteHeader } from "@/components/SiteChrome";
import { site } from "@/lib/site";
import { organizationLd, websiteLd } from "@/lib/structured-data";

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
  alternates: { canonical: "/" },
};

export const viewport: Viewport = {
  themeColor: "#20164D",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-KE">
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <SiteHeader />
        <main id="main">{children}</main>
        <CompareBar />
        <SiteFooter />
        <JsonLd data={[organizationLd(), websiteLd()]} />
      </body>
    </html>
  );
}
