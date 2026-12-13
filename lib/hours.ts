import type { OpeningHours } from "./erp/types";

/**
 * Opening hours as the ERP holds them, one row per group of days:
 * { days: "Mon–Fri" | "Sat" | "Mon–Sat" | "Sun" | "Daily" | "Sun & public holidays", hours: "08:30–18:30" | "8am–7pm" | "Closed" }.
 * Collection points (E-commerce → Settings) use "8:30–18:30"; Deed Xpress agents type "8am–7pm",
 * so both forms are read. A row for public holidays applies on the dates in `holidays`;
 * without one, a point is closed on a holiday.
 *
 * Pure and safe in the browser: product pages work out "Collect today / tomorrow / Monday"
 * where the customer is, so a cached page never says "today" on a closed day.
 */

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const ALL = [0, 1, 2, 3, 4, 5, 6];

/** "Mon–Fri", "Monday to Friday", "Mon, Wed & Fri", "Daily", "Weekdays" → days of the week (0 = Sunday). */
function daysOf(spec: string): number[] {
  const s = spec.toLowerCase();
  if (/daily|every ?day|all week|7 days|^open$|mon\w*\s*[-–—]\s*sun/.test(s)) return ALL;
  const out = new Set<number>();
  if (/weekdays?/.test(s)) [1, 2, 3, 4, 5].forEach((d) => out.add(d));
  if (/weekends?/.test(s)) [0, 6].forEach((d) => out.add(d));
  for (const part of s.split(/,|&|\band\b|\//)) {
    const [a, b] = part.split(/[–—-]|\bto\b/).map((x) => DAYS.findIndex((d) => x.trim().startsWith(d.toLowerCase())));
    if (a === undefined || a < 0) continue;
    if (b === undefined || b < 0) {
      out.add(a);
      continue;
    }
    for (let d = a; ; d = (d + 1) % 7) {
      out.add(d);
      if (d === b) break;
    }
  }
  return [...out];
}

const forHolidays = (spec: string) => /holiday/i.test(spec);

/** "8:30", "08:30", "8.30", "8am", "8:30 pm", "noon" → minutes past midnight; NaN if unreadable. */
function minutes(t: string): number {
  const s = t.trim().toLowerCase();
  if (s === "noon") return 12 * 60;
  if (s === "midnight") return 24 * 60;
  const m = s.match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?$/);
  if (!m) return NaN;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  const ap = m[3]?.[0];
  if (ap === "p" && h < 12) h += 12;
  if (ap === "a" && h === 12) h = 0;
  return h * 60 + min;
}

/** "08:30–18:30", "8am - 7pm", "8:30 to 6:30pm", "24 hours" → { open, close }; null when closed or unreadable. */
function span(hours: string): { open: number; close: number } | null {
  if (/closed/i.test(hours)) return null;
  if (/24\s*(h|hours|hrs)/i.test(hours)) return { open: 0, close: 24 * 60 };
  const [a, b] = hours.split(/\s*(?:[–—-]|\bto\b)\s*/i);
  if (!a || !b) return null;
  let close = minutes(b);
  let open = minutes(a);
  // "8–7pm", "1–5pm": the opening takes the closing's am/pm unless that would open after closing.
  const suffix = b.match(/[ap]\.?m\.?$/i)?.[0];
  if (suffix && !/[ap]\.?m\.?$/i.test(a)) {
    const same = minutes(`${a}${suffix}`);
    open = same < close ? same : minutes(`${a}am`);
  }
  if (!Number.isFinite(open) || !Number.isFinite(close)) return null;
  // "9–6" with no am/pm: a close before the opening is in the afternoon.
  if (close <= open && close < 12 * 60) close += 12 * 60;
  if (close <= open) return null;
  return { open, close };
}

export function hoursOn(hours: OpeningHours[], day: number, holiday = false): { open: number; close: number } | null {
  if (holiday) {
    const row = hours.find((h) => forHolidays(h.days));
    return row ? span(row.hours) : null;
  }
  for (const h of hours) {
    if (forHolidays(h.days) && !daysOf(h.days.replace(/public holidays?|holidays?/gi, "")).length) continue;
    if (!daysOf(h.days).includes(day)) continue;
    return span(h.hours);
  }
  return null;
}

/** Day of week, minutes past midnight and the date (YYYY-MM-DD) in Nairobi. */
export function nairobiNow(d: Date = new Date()): { day: number; mins: number; ymd: string } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { day: DAYS.indexOf(get("weekday")), mins: (Number(get("hour")) % 24) * 60 + Number(get("minute")), ymd: `${get("year")}-${get("month")}-${get("day")}` };
}

export function isOpenNow(hours: OpeningHours[], d?: Date, holidays: readonly string[] = []): boolean {
  const { day, mins, ymd } = nairobiNow(d);
  const h = hoursOn(hours, day, holidays.includes(ymd));
  return Boolean(h && mins >= h.open && mins < h.close);
}

export function opensLate(hours: OpeningHours[]): boolean {
  return ALL.some((d) => (hoursOn(hours, d)?.close ?? 0) >= 20 * 60);
}

export function opensSunday(hours: OpeningHours[]): boolean {
  return hoursOn(hours, 0) !== null;
}

export const fmtTime = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function todayLine(hours: OpeningHours[], d?: Date, lang: "en" | "sw" = "en", holidays: readonly string[] = []): string {
  const { day, ymd } = nairobiNow(d);
  const h = hoursOn(hours, day, holidays.includes(ymd));
  if (lang === "sw") return h ? `Iko wazi leo ${fmtTime(h.open)}–${fmtTime(h.close)}` : "Imefungwa leo";
  return h ? `Open today ${fmtTime(h.open)}–${fmtTime(h.close)}` : "Closed today";
}

// ---------------------------------------------------------------- the collection day

/** Kenya's fixed-date public holidays (MM-DD). Easter and Eid move: add them with STORE_HOLIDAYS. */
const KENYA_FIXED = ["01-01", "05-01", "06-01", "10-10", "10-20", "12-12", "12-25", "12-26"];

/**
 * Dates (YYYY-MM-DD) the collection points are closed for a public holiday.
 * STORE_HOLIDAYS: comma-separated dates added to Kenya's fixed holidays, or "none" for no holidays.
 * A holiday on a Sunday is also off on the Monday, as in Kenya.
 */
export function storeHolidays(env: string | undefined = process.env.STORE_HOLIDAYS, now: Date = new Date()): string[] {
  if (env?.trim().toLowerCase() === "none") return [];
  const y = Number(nairobiNow(now).ymd.slice(0, 4));
  const out = new Set<string>();
  for (const year of [y, y + 1])
    for (const md of KENYA_FIXED) {
      const date = `${year}-${md}`;
      out.add(date);
      if (new Date(`${date}T12:00:00Z`).getUTCDay() === 0) out.add(addDays(date, 1));
    }
  for (const d of (env ?? "").split(/[,\s]+/)) if (/^\d{4}-\d{2}-\d{2}$/.test(d)) out.add(d);
  return [...out].sort();
}

function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export interface CollectionDay {
  /** Days from today in Nairobi: 0 today, 1 tomorrow. */
  offset: number;
  ymd: string;
  weekday: number;
  /** Ready from this time (minutes past midnight); null when ready now. */
  from: number | null;
}

export interface CollectionOptions {
  now?: Date;
  holidays?: readonly string[];
  /** Orders placed this close to closing are ready the next open day. */
  cutoffMins?: number;
  /** Days before the order can be ready anywhere: 1 for an upgrade or a move from the other location. */
  prepDays?: number;
}

/** Minutes before closing after which an order is ready the next open day (STORE_COLLECT_CUTOFF_MINUTES, default 60). */
export function collectCutoff(env: string | undefined = process.env.STORE_COLLECT_CUTOFF_MINUTES): number {
  const n = Number(env);
  return env && Number.isFinite(n) && n >= 0 ? n : 60;
}

/**
 * The first day an order can be collected at a point with these hours: today if it is open
 * and the cut-off hasn't passed, otherwise the next open day that isn't a holiday.
 * Null when the hours aren't known, or the point isn't open in the next three weeks.
 */
export function nextCollection(hours: OpeningHours[], opts: CollectionOptions = {}): CollectionDay | null {
  if (!hours.length) return null;
  const { now = new Date(), holidays = [], cutoffMins = 60, prepDays = 0 } = opts;
  const { day, mins, ymd } = nairobiNow(now);
  for (let offset = Math.max(0, prepDays); offset <= 21; offset++) {
    const date = addDays(ymd, offset);
    const weekday = (day + offset) % 7;
    const h = hoursOn(hours, weekday, holidays.includes(date));
    if (!h) continue;
    if (offset === 0) {
      if (mins >= h.close - cutoffMins) continue;
      return { offset, ymd: date, weekday, from: mins < h.open ? h.open : null };
    }
    return { offset, ymd: date, weekday, from: h.open };
  }
  return null;
}

/** The earliest of several points' collection days. */
export function earliest(days: Array<CollectionDay | null>): CollectionDay | null {
  return days.reduce<CollectionDay | null>((best, d) => (d && (!best || d.offset < best.offset || (d.offset === best.offset && (d.from ?? 0) < (best.from ?? 0))) ? d : best), null);
}

/** The moment (as a Date) the order is ready, for the order record. */
export function collectionDate(c: CollectionDay, now: Date = new Date()): Date {
  if (c.offset === 0 && c.from === null) return now;
  return new Date(`${c.ymd}T${fmtTime(c.from ?? 0)}:00+03:00`);
}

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

const at = (c: CollectionDay, lang: "en" | "sw") => (c.from === null ? "" : lang === "sw" ? ` kuanzia ${fmtTime(c.from)}` : ` from ${fmtTime(c.from)}`);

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

/**
 * The line under a collection point at checkout: "Open today 08:30–18:30 · Ready today",
 * "Closed today · Ready Monday from 09:00".
 */
export function pointLine(hours: OpeningHours[], c: CollectionDay | null, lang: "en" | "sw" = "en", now?: Date, holidays: readonly string[] = []): string {
  if (!hours.length) return readyLine(c, lang);
  return `${todayLine(hours, now, lang, holidays)} · ${readyLine(c, lang)}`;
}

/** "Open today 08:00–19:00", or on a closed day "Closed today · Opens Monday from 10:00". */
export function openLine(hours: OpeningHours[], lang: "en" | "sw" = "en", now?: Date, holidays: readonly string[] = []): string {
  const today = todayLine(hours, now, lang, holidays);
  const { day, ymd } = nairobiNow(now);
  if (!hours.length || hoursOn(hours, day, holidays.includes(ymd))) return hours.length ? today : "";
  const next = nextCollection(hours, { now, holidays, cutoffMins: 0, prepDays: 1 });
  if (!next) return today;
  return `${today} · ${lang === "sw" ? "Inafunguliwa" : "Opens"} ${dayWord(next, lang)}${at(next, lang)}`;
}
