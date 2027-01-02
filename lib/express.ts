/** A mixed order waits for the slowest item. Zero days means local timing needs confirmation. */
export function basketTiming(ranges: Array<{ min: number; max: number } | null | undefined>) {
  const max = Math.max(0, ...ranges.map(r => r?.max ?? 0));
  if (!max) return ranges.some(r => r?.max === 0) ? "express" : null;
  const min = Math.max(0, ...ranges.map(r => r?.min ?? 0));
  return min === max ? String(max) : `${min}–${max}`;
}

type Lang = "en" | "sw";
type Timing = { leadTimeDaysMin: number; leadTimeDaysMax: number; leadTimeMinutes?: number };

// A legacy range is a reason to offer a stock check, never proof of physical stock.
// An explicit ERP value takes precedence, including zero (standard order).
export function expressMinutes(v?: Timing): number | null {
  if (!v) return null;
  if (v.leadTimeMinutes !== undefined) {
    const n = v.leadTimeMinutes;
    return Number.isInteger(n) && n > 0 && n <= 480 ? Math.max(30, n) : null;
  }
  return v.leadTimeDaysMin === 2 && v.leadTimeDaysMax === 4 ? 30 : null;
}

export function expressLabel(lang: Lang, minutes: number, open = false) {
  const sw = lang === "sw";
  const short = open
    ? (sw ? "Inapatikana leo baada ya uthibitisho" : "Available today on confirmation")
    : (sw ? `Uliza kuhusu usafirishaji wa dakika ${minutes}` : `Check ${minutes}-min CBD delivery`);
  const label = sw
    ? `Tunaweza kukuletea Nairobi CBD kwa dakika ${minutes} tu baada ya kuthibitisha bidhaa wakati wa saa za kazi.`
    : `Nairobi CBD delivery in as little as ${minutes} minutes during shop hours, subject to stock confirmation.`;
  return { short, label };
}

export function waitForConfirmation(lang: Lang) {
  return lang === "sw" ? "Subiri SMS kabla ya kuja kuchukua bidhaa." : "Wait for our SMS before travelling to collect.";
}

/** Only explicit supplier timing can replace a backorder in machine-readable listings. */
export function confirmedExpress(v?: Timing & { orderable: boolean; maxQty?: number | null }) {
  return Boolean(v?.orderable && v.maxQty !== 0 && v.leadTimeMinutes !== undefined && expressMinutes(v));
}
