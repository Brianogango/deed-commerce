"use client";

import { createContext, useContext, useEffect } from "react";

type Lang = "en" | "sw";
const Ctx = createContext<Lang>("en");

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  // The page's own language, for screen readers and translators: the root layout is shared by both languages.
  useEffect(() => {
    document.documentElement.lang = lang === "sw" ? "sw-KE" : "en-KE";
  }, [lang]);
  return <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
}

export function useLang(): Lang {
  return useContext(Ctx);
}

/** Small per-component strings for client components: useText({ en: {...}, sw: {...} }). */
export function useText<T>(text: { en: T; sw: T }): T {
  return text[useContext(Ctx)];
}
