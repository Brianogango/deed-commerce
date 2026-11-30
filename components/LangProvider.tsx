"use client";

import { createContext, useContext } from "react";

type Lang = "en" | "sw";
const Ctx = createContext<Lang>("en");

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
}

export function useLang(): Lang {
  return useContext(Ctx);
}

/** Small per-component strings for client components: useText({ en: {...}, sw: {...} }). */
export function useText<T>(text: { en: T; sw: T }): T {
  return text[useContext(Ctx)];
}
