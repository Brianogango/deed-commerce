/**
 * Languages (Phase 4: Kiswahili). English stays at the plain addresses;
 * Kiswahili lives under /sw so search engines and assistants can find it.
 * Both are served from the app/[lang] tree: proxy.ts rewrites plain
 * addresses to /en. Language preferences never change a public URL's content.
 */
export const LANGS = ["en", "sw"] as const;
export type Lang = (typeof LANGS)[number];
export const LANG_COOKIE = "deed_lang";
export const DEFAULT_LANG: Lang = "en";

export function isLang(v: unknown): v is Lang {
  return typeof v === "string" && (LANGS as readonly string[]).includes(v);
}

export function asLang(v: unknown): Lang {
  return isLang(v) ? v : DEFAULT_LANG;
}

/** The public address of a store page in a language: /c/laptops or /sw/c/laptops. */
export function localePath(lang: Lang, path: string): string {
  const clean = path.startsWith("/") ? path : `/${path}`;
  if (lang === "en") return clean;
  return clean === "/" ? "/sw" : `/sw${clean}`;
}

/**
 * Pages with a full Kiswahili translation. Others still render under /sw (with
 * the Kiswahili header and footer) but are kept out of search until translated.
 */
export const TRANSLATED = [/^\/$/, /^\/c\//, /^\/p\//, /^\/renewed\//, /^\/search$/, /^\/deals$/, /^\/brands\//, /^\/help(\/grades)?$/, /^\/cart$/, /^\/checkout(\/status\/.+)?$/, /^\/sign-in(\/code|\/welcome)?$/, /^\/orders\/[^/]+$/, /^\/lipa-pole-pole$/, /^\/trade-in$/, /^\/services$/, /^\/business$/, /^\/xpress$/, /^\/privacy$/, /^\/repairs(\/track)?$/, /^\/warranty$/, /^\/xpress\/apply$/, /^\/parts$/, /^\/ai$/];

export function isTranslated(path: string): boolean {
  return TRANSLATED.some((r) => r.test(path));
}

/** Only translated storefront destinations get a Kiswahili prefix. */
export function storeHref(lang: Lang, href: string): string {
  if (lang !== "sw" || !href.startsWith("/") || href.startsWith("//")) return href;
  const path = href.split(/[?#]/, 1)[0]!;
  return isTranslated(path) ? localePath(lang, path) + href.slice(path.length) : href;
}
