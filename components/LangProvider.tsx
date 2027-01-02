"use client";

import { createContext, useContext, useEffect } from "react";

import { setShopRules, type ShopRules, withRules } from "@/lib/shop-rules";

type Lang = "en" | "sw";
const Ctx = createContext<Lang>("en");
const SpriteCtx = createContext("/icons.svg");

/** `sprite`: where the icons are (components/Icon.tsx), for icons drawn by client components.
 *  `rules`: the shop's terms from the ERP, so text written in the browser shows the same numbers as the server's. */
export function LangProvider({ lang, rules, sprite = "/icons.svg", children }: { lang: Lang; rules?: ShopRules; sprite?: string; children: React.ReactNode }) {
  // Before the children render: they read it while rendering.
  if (rules) setShopRules(rules);
  // The page's own language, for screen readers and translators: the root layout is shared by both languages.
  useEffect(() => {
    document.documentElement.lang = lang === "sw" ? "sw-KE" : "en-KE";
  }, [lang]);
  return (
    <Ctx.Provider value={lang}>
      <SpriteCtx.Provider value={sprite}>{children}</SpriteCtx.Provider>
    </Ctx.Provider>
  );
}

/** An icon from the sprite, in a client component. `w`: the drawing's width; its height is always 512 (Font Awesome 6). */
export function ClientIcon({ name, w }: { name: string; w: number }) {
  const sprite = useContext(SpriteCtx);
  return (
    <svg className="icon" viewBox={`0 0 ${w} 512`} aria-hidden="true" focusable="false">
      <use href={`${sprite}#${name}`} />
    </svg>
  );
}

export function useLang(): Lang {
  return useContext(Ctx);
}

/** Small per-component strings for client components: useText({ en: {...}, sw: {...} }). */
export function useText<T>(text: { en: T; sw: T }): T {
  return withRules(text[useContext(Ctx)]);
}
