import type { CollectionDay } from "./hours";
export type { CollectionDay } from "./hours";

export const fmtTime = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

const WEEKDAY = {
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  sw: ["Jumapili", "Jumatatu", "Jumanne", "Jumatano", "Alhamisi", "Ijumaa", "Jumamosi"],
};
const MONTH = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  sw: ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ago", "Sep", "Okt", "Nov", "Des"],
};

/** "today", "tomorrow", "Monday", "Mon 28 Dec" (Kiswahili: leo, kesho, Jumatatu …). */
export function dayWord(c: CollectionDay, lang: "en" | "sw" = "en"): string {
  if (c.offset === 0) return lang === "sw" ? "leo" : "today";
  if (c.offset === 1) return lang === "sw" ? "kesho" : "tomorrow";
  const name = WEEKDAY[lang][c.weekday]!;
  if (c.offset < 7) return name;
  const [, m, d] = c.ymd.split("-").map(Number);
  return `${name.slice(0, 3)} ${d} ${MONTH[lang][m! - 1]}`;
}

export const at = (c: CollectionDay, lang: "en" | "sw") => (c.from === null ? "" : lang === "sw" ? ` kuanzia ${fmtTime(c.from)}` : ` from ${fmtTime(c.from)}`);

/** "Collect today", "Collect Monday from 09:00" (Kiswahili "Chukua leo", "Chukua Jumatatu kuanzia 09:00"). */
export function collectLine(c: CollectionDay | null, lang: "en" | "sw" = "en"): string {
  if (!c) return lang === "sw" ? "Tayari kuchukuliwa" : "Ready to collect";
  return `${lang === "sw" ? "Chukua" : "Collect"} ${dayWord(c, lang)}${at(c, lang)}`;
}

/** "Ready today", "Ready Monday from 09:00" (Kiswahili "Tayari leo", "Tayari Jumatatu kuanzia 09:00"). */
export function readyLine(c: CollectionDay | null, lang: "en" | "sw" = "en"): string {
  if (!c) return lang === "sw" ? "Tutakutumia SMS ikiwa tayari" : "We text you when it's ready";
  return `${lang === "sw" ? "Tayari" : "Ready"} ${dayWord(c, lang)}${at(c, lang)}`;
}
