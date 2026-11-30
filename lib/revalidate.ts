import { revalidatePath } from "next/cache";

import { LANGS } from "./i18n/config";

/**
 * Store pages render under /en and /sw (app/[lang]); refresh both copies of a page.
 * A route pattern such as "/renewed/[slug]" refreshes every page of that route in both languages.
 */
export function revalidateStore(path: string, type?: "page" | "layout") {
  if (path.includes("[")) {
    revalidatePath(`/[lang]${path === "/" ? "" : path}`, type);
    return;
  }
  for (const lang of LANGS) revalidatePath(`/${lang}${path === "/" ? "" : path}`, type);
}
