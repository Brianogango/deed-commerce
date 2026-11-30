import { asLang, isTranslated, type Lang, LANGS, localePath } from "./config";
import { type Dict, en } from "./en";
import { sw } from "./sw";
import { site } from "../site";

export type { Dict, Lang };
export { asLang, LANGS, localePath };

export function dict(lang: Lang): Dict {
  return lang === "sw" ? sw : en;
}

/** Per-page addresses: canonical in its own language, hreflang to both; untranslated /sw pages stay out of search. */
export function pageMeta(lang: Lang, path: string) {
  const translated = isTranslated(path);
  return {
    alternates: {
      canonical: localePath(lang, path),
      languages: translated ? { "en-KE": path, "sw-KE": localePath("sw", path), "x-default": path } : undefined,
    },
    ...(lang === "sw" && !translated ? { robots: { index: false, follow: true } } : site.indexable ? {} : { robots: { index: false, follow: false } }),
  };
}

/** Dates in the shopper's language, Nairobi time. */
export function locale(lang: Lang): string {
  return lang === "sw" ? "sw-KE" : "en-GB";
}
