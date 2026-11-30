import "server-only";

import { cache } from "react";

import { asLang, type Lang } from "./config";
import { dict } from "./index";

/**
 * The page's language for this request, so shared server components (product
 * cards, prices, breadcrumbs) don't need it passed down. Each page sets it
 * from its params before rendering its children; layouts set it too.
 */
const store = cache(() => ({ lang: "en" as Lang }));

export function setRequestLang(lang: Lang) {
  store().lang = lang;
}

export function getRequestLang(): Lang {
  return store().lang;
}

/** In a page or layout: read [lang], remember it for this request, return it with its dictionary. */
export async function pageLang(params: Promise<{ lang: string }>) {
  const lang = asLang((await params).lang);
  setRequestLang(lang);
  return { lang, t: dict(lang) };
}
