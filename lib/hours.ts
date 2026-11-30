import type { OpeningHours } from "./erp/types";

/**
 * Opening hours as the ERP location record holds them:
 * { days: "Mon–Fri" | "Sat" | "Mon–Sat" | "Sun", hours: "08:30–18:30" | "Closed" }.
 */

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function dayRange(spec: string): number[] {
  const [a, b] = spec.split(/[–-]/).map((s) => DAYS.indexOf(s.trim().slice(0, 3)));
  if (a === undefined || a < 0) return [];
  if (b === undefined || b < 0) return [a];
  const out: number[] = [];
  for (let d = a; ; d = (d + 1) % 7) {
    out.push(d);
    if (d === b) break;
  }
  return out;
}

function minutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function hoursOn(hours: OpeningHours[], day: number): { open: number; close: number } | null {
  for (const h of hours) {
    if (!dayRange(h.days).includes(day)) continue;
    if (/closed/i.test(h.hours)) return null;
    const [o, c] = h.hours.split(/[–-]/);
    if (!o || !c) return null;
    return { open: minutes(o), close: minutes(c) };
  }
  return null;
}

/** Day of week and minutes past midnight in Nairobi. */
export function nairobiNow(d: Date = new Date()): { day: number; mins: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Nairobi", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { day: DAYS.indexOf(get("weekday")), mins: Number(get("hour")) * 60 + Number(get("minute")) };
}

export function isOpenNow(hours: OpeningHours[], d?: Date): boolean {
  const { day, mins } = nairobiNow(d);
  const h = hoursOn(hours, day);
  return Boolean(h && mins >= h.open && mins < h.close);
}

export function opensLate(hours: OpeningHours[]): boolean {
  return [0, 1, 2, 3, 4, 5, 6].some((d) => (hoursOn(hours, d)?.close ?? 0) >= 20 * 60);
}

export function opensSunday(hours: OpeningHours[]): boolean {
  return hoursOn(hours, 0) !== null;
}

const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function todayLine(hours: OpeningHours[], d?: Date, lang: "en" | "sw" = "en"): string {
  const { day } = nairobiNow(d);
  const h = hoursOn(hours, day);
  if (lang === "sw") return h ? `Iko wazi leo ${fmt(h.open)}–${fmt(h.close)}` : "Imefungwa leo";
  return h ? `Open today ${fmt(h.open)}–${fmt(h.close)}` : "Closed today";
}
