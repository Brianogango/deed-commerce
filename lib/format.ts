/** Writing rules from §14.6: prices as "KES 33,750" (excluding VAT), dates as "Sat 29 Nov". */

/**
 * Prices are shown and charged without VAT. VAT (16% in Kenya) is added only
 * when the customer asks for it at checkout, on the items (not on delivery).
 */
export const VAT_RATE = 0.16;

/** The VAT added on `amount` (whole shillings) when the customer asks for it. */
export function vatOn(amount: number): number {
  return Math.round(amount * VAT_RATE);
}

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
export const KES_NUMBER = KES;

export function formatKes(amount: number): string {
  return `KES ${KES.format(Math.round(amount))}`;
}

/** "+ 2,000" or "− 3,000" for upgrade deltas; empty string for 0. */
export function formatDelta(amount: number): string {
  if (amount === 0) return "";
  return `${amount > 0 ? "+" : "−"} ${KES.format(Math.abs(amount))}`;
}

const TZ = "Africa/Nairobi";

type Lang = "en" | "sw";
const LOC = { en: "en-GB", sw: "sw-KE" } as const;

export function formatDate(isoOrDate: string | Date, lang: Lang = "en"): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  const weekday = d.toLocaleDateString(LOC[lang], { weekday: "short", timeZone: TZ });
  const day = d.toLocaleDateString(LOC[lang], { day: "numeric", timeZone: TZ });
  const month = d.toLocaleDateString(LOC[lang], { month: "short", timeZone: TZ });
  return `${weekday} ${day} ${month}`;
}

export function formatLongDate(isoOrDate: string | Date, lang: Lang = "en"): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  return d.toLocaleDateString(LOC[lang], { day: "numeric", month: "short", year: "numeric", timeZone: TZ });
}

/** "2d 14h", "5h 20m" or "12m" until a moment. */
export function formatTimeLeft(endsAt: string, now: number = Date.now(), lang: "en" | "sw" = "en"): string {
  const ms = Math.max(0, new Date(endsAt).getTime() - now);
  const mins = Math.floor(ms / 60_000);
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (lang === "sw") {
    if (days > 0) return `siku ${days} saa ${hours}`;
    if (hours > 0) return `saa ${hours} dakika ${m}`;
    return `dakika ${m}`;
  }
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${m}m`;
  return `${m}m`;
}

/** "about 4h 50m" for battery runtime. */
export function formatRuntime(minutes: number, lang: Lang = "en"): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (lang === "sw") return m ? `takriban saa ${h} dakika ${m}` : `takriban saa ${h}`;
  return m ? `about ${h}h ${m}m` : `about ${h}h`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "14 Dec" */
export function formatShortDate(isoOrDate: string | Date, lang: Lang = "en"): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  return d.toLocaleDateString(LOC[lang], { day: "numeric", month: "short", timeZone: TZ });
}

/** "Sat 18:00" */
export function formatWeekdayTime(isoOrDate: string | Date, lang: Lang = "en"): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  return d.toLocaleString(LOC[lang], { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ });
}

/** "14 Dec, 18:00" */
export function formatDateTime(isoOrDate: string | Date, lang: Lang = "en"): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  return d.toLocaleString(LOC[lang], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ });
}

/** "Jane Wanjiku" from a customer's first and last name; empty when neither is set. */
export function fullName(p: { firstName?: string | null; lastName?: string | null }): string {
  return [p.firstName, p.lastName].filter(Boolean).join(" ");
}
