import { asLang, isTranslated, type Lang, LANGS, localePath } from "./config";
import { type Dict, en } from "./en";
import { sw } from "./sw";
import { site } from "../site";

export type { Dict, Lang };
export { asLang, LANGS, localePath };

export function dict(lang: Lang): Dict {
  return lang === "sw" ? sw : en;
}

/** The picture link previews show (WhatsApp, Facebook, X, Google Discover) when a page has none of its own. */
export const DEFAULT_SHARE_IMAGE = { url: "/brand/og.png", width: 1200, height: 630, alt: "Deed Technologies" };

export type ShareImage = { url: string; width?: number; height?: number; alt?: string };

/**
 * A product's own first photo for link previews. Illustrations (stand-ins) and SVGs are skipped: WhatsApp and
 * Facebook don't show SVG, and a drawing shouldn't stand in for the product when it's shared.
 */
export function productShareImage(images: { url: string; alt: string; width: number; height: number }[], name: string): ShareImage | undefined {
  const img = images.find((i) => !i.url.startsWith("/standin/") && !/\.svg(?:$|\?)/i.test(i.url));
  return img ? { url: img.url, width: img.width, height: img.height, alt: img.alt || name } : undefined;
}

/**
 * Per-page addresses: canonical in its own language, hreflang to both; untranslated /sw pages stay out of search.
 * Also the link preview (Open Graph): page address, language, site name and a picture. Next.js replaces a parent's
 * openGraph object whole rather than merging it, so every page gets the full set here.
 */
export function pageMeta(lang: Lang, path: string, share?: { image?: ShareImage; type?: "website" | "article" }) {
  const translated = isTranslated(path);
  const canonical = localePath(lang, path);
  return {
    alternates: {
      canonical,
      languages: translated ? { "en-KE": path, "sw-KE": localePath("sw", path), "x-default": path } : undefined,
    },
    openGraph: {
      type: share?.type ?? "website",
      url: canonical,
      siteName: site.name,
      locale: lang === "sw" ? "sw_KE" : "en_KE",
      images: [share?.image ?? DEFAULT_SHARE_IMAGE],
    },
    ...(lang === "sw" && !translated ? { robots: { index: false, follow: true } } : site.indexable ? {} : { robots: { index: false, follow: false } }),
  };
}

/** Dates in the shopper's language, Nairobi time. */
export function locale(lang: Lang): string {
  return lang === "sw" ? "sw-KE" : "en-GB";
}
