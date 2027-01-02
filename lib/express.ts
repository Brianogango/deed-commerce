/** A mixed order waits for the slowest item. Zero days means local timing needs confirmation. */
export function basketTiming(ranges: Array<{ min: number; max: number } | null | undefined>) {
  const max = Math.max(0, ...ranges.map(r => r?.max ?? 0));
  if (!max) return ranges.some(r => r?.max === 0) ? "express" : null;
  const min = Math.max(0, ...ranges.map(r => r?.min ?? 0));
  return min === max ? String(max) : `${min}–${max}`;
}

type Lang = "en" | "sw";
type Timing = { leadTimeDaysMin: number; leadTimeDaysMax: number; leadTimeMinutes?: number };

// Set in the ERP (E-commerce → Settings → Express delivery). Without it, or at zero, the usual working days apply.
export function expressMinutes(v?: Timing): number | null {
  const n = v?.leadTimeMinutes;
  return typeof n === "number" && Number.isInteger(n) && n > 0 && n <= 480 ? Math.max(30, n) : null;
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

/** The fewest minutes offered on anything that can be ordered now, for the home page; null when nothing is. */
export function bestExpress(products: Array<{ vendorOption?: Timing & { orderable: boolean; maxQty?: number | null } }>): number | null {
  const all = products.flatMap((p) => {
    const n = p.vendorOption?.orderable && p.vendorOption.maxQty !== 0 ? expressMinutes(p.vendorOption) : null;
    return n ? [n] : [];
  });
  return all.length ? Math.min(...all) : null;
}
