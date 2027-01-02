"use client";

import { createContext, useContext, useEffect } from "react";

import { setShopRules, type ShopRules, withRules } from "@/lib/shop-rules";

type Lang = "en" | "sw";
const Ctx = createContext<Lang>("en");

/** `rules`: the shop's terms from the ERP, so text written in the browser shows the same numbers as the server's. */
export function LangProvider({ lang, rules, children }: { lang: Lang; rules?: ShopRules; children: React.ReactNode }) {
  // Before the children render: they read it while rendering.
  if (rules) setShopRules(rules);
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
  return withRules(text[useContext(Ctx)]);
}
