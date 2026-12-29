import type { Metadata, Viewport } from "next";
import { preload } from "react-dom";

import { Toasts } from "@/components/Toasts";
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

// Marks each photo as it finishes (or fails) so its loading shimmer stops at once instead of running its
// full few seconds over a photo that is already there: on a page of product cards that was every photo
// repainting each frame. Runs before the body is read, so no image load is missed.
const MARK_LOADED_IMAGES =
  "addEventListener('load',function(e){var t=e.target;t&&t.tagName==='IMG'&&t.setAttribute('data-loaded','')},true);" +
  "addEventListener('error',function(e){var t=e.target;t&&t.tagName==='IMG'&&t.setAttribute('data-loaded','')},true);";

// Remembers which button was pressed last (data-pressed), so when several buttons go busy together
// ("Approve" and "Decline" share one wait) only the one that was pressed shows the spinner (globals.css,
// .btn[aria-busy]). Pressing Enter in a form counts as pressing its submit button.
const MARK_PRESSED_BUTTON =
  "addEventListener('click',function(e){var t=e.target,b=t&&t.closest&&t.closest('button,.btn');if(!b)return;" +
  "var p=document.querySelectorAll('[data-pressed]');for(var i=0;i<p.length;i++)p[i]!==b&&p[i].removeAttribute('data-pressed');" +
  "b.setAttribute('data-pressed','')},true);";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // The one text font, fetched with the page rather than after the stylesheet asks for it. Through React's
  // preload() it's listed once; a <link> written in <head> was sent twice.
  preload("/fonts/source-sans-3-latin.woff2", { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  return (
    <html lang="en-KE">
      {/* Store pages add their header, footer and language in app/[lang]/layout.tsx; the business portal has its own. */}
      <head>
        <script dangerouslySetInnerHTML={{ __html: MARK_LOADED_IMAGES + MARK_PRESSED_BUTTON }} />
      </head>
      <body suppressHydrationWarning>
        {children}
        <Toasts />
      </body>
    </html>
  );
}
