import { availability, currentPrice, modelKey, oneCardPerModel } from "./catalog";
import type { Product } from "./erp/types";
import { productKind } from "./key-features";

/**
 * Product page suggestions: "Complete your setup" (things bought with it) and
 * "Other options" (alternatives to it).
 *
 * Setup slots are generic on purpose: a bag, a mouse or Office fits any laptop.
 * Parts that must match the machine (chargers, batteries, RAM, ink) are only
 * suggested when the ERP links them (worksWith / addOnIds) or, for ink, when
 * its name names this printer's model, so the store never suggests a part that
 * doesn't fit.
 */

export type SetupSlot = "bag" | "mouse" | "keyboard" | "audio" | "office" | "security" | "power" | "monitor" | "storage" | "cable" | "ink" | "linked" | "arm" | "paper" | "webcam" | "stand";

interface SlotRule {
  slot: SetupSlot;
  match: RegExp;
  /** Departments a match may come from; leave out for any. */
  from?: string[];
}

const not = (p: Product, re: RegExp) => !re.test(`${p.name} ${p.categoryName}`);

const RULES: Record<string, SlotRule[]> = {
  laptops: [
    { slot: "bag", match: /\b(bag|backpack|sleeve|case)\b/i, from: ["parts-accessories"] },
    { slot: "mouse", match: /\bmouse\b/i, from: ["parts-accessories"] },
    { slot: "office", match: /\b(office|microsoft 365)\b/i, from: ["software"] },
    { slot: "security", match: /\b(antivirus|internet security|kaspersky|eset|norton|bitdefender)\b/i, from: ["software"] },
    { slot: "audio", match: /\b(earbuds|headset|headphones?)\b/i, from: ["parts-accessories"] },
    { slot: "power", match: /\b(ups|surge|power bank)\b/i },
  ],
  "desktops-monitors": [
    { slot: "keyboard", match: /\b(keyboard|combo)\b/i, from: ["parts-accessories"] },
    { slot: "mouse", match: /\bmouse\b/i, from: ["parts-accessories"] },
    { slot: "power", match: /\b(ups|uninterrupt\w*|surge)\b/i },
    { slot: "office", match: /\b(office|microsoft 365)\b/i, from: ["software"] },
    { slot: "monitor", match: /\bmonitor\b/i, from: ["desktops-monitors"] },
  ],
  "cctv-security": [
    { slot: "storage", match: /\b(surveillance|purple|skyhawk|hard (disk|drive)|hdd)\b/i },
    { slot: "power", match: /\b(ups|uninterrupt\w*|surge)\b/i },
    { slot: "cable", match: /\b(cat ?6|cat ?5e?|coaxial|rg59|ethernet cable|patch cable)\b/i },
    { slot: "monitor", match: /\bmonitor\b/i, from: ["desktops-monitors"] },
  ],
  networking: [
    { slot: "cable", match: /\b(cat ?6|cat ?5e?|ethernet cable|patch cable)\b/i },
    { slot: "power", match: /\b(ups|uninterrupt\w*|surge)\b/i },
  ],
  "printers-scanners": [
    { slot: "cable", match: /\busb (printer )?cable\b/i },
    { slot: "power", match: /\b(surge|ups)\b/i },
  ],
};

/**
 * What goes with each kind of product, where the department's rules don't fit it: a monitor sits in
 * "Desktops & monitors" but wants a cable and an arm, not another monitor; a printer wants paper.
 */
const KIND_RULES: Partial<Record<ReturnType<typeof productKind>, SlotRule[]>> = {
  monitor: [
    { slot: "cable", match: /\b(hdmi|displayport|display port|dp|usb-?c|vga)\b.*\b(cable|adapter|converter)\b|\b(cable|adapter|converter)\b.*\b(hdmi|displayport|vga)\b/i },
    { slot: "arm", match: /\bmonitor\b.*\b(arm|stand|mount|bracket)\b|\b(arm|stand|mount|bracket)\b.*\bmonitor\b/i },
    { slot: "keyboard", match: /\b(keyboard|combo)\b/i, from: ["parts-accessories"] },
    { slot: "webcam", match: /\b(webcam|web cam)\b/i },
    { slot: "power", match: /\b(ups|uninterrupt\w*|surge)\b/i },
  ],
  printer: [
    { slot: "paper", match: /\b(a4|a3|photo)\b.*\bpaper\b|\bpaper\b.*\b(ream|a4|a3)\b|\bphoto paper\b/i },
    { slot: "cable", match: /\busb (printer )?cable\b|\bprinter cable\b/i },
    { slot: "power", match: /\b(surge|ups|stabili[sz]er)\b/i },
  ],
  computer: [
    { slot: "bag", match: /\b(bag|backpack|sleeve)\b/i, from: ["parts-accessories"] },
    { slot: "mouse", match: /\bmouse\b/i, from: ["parts-accessories"] },
    { slot: "office", match: /\b(office|microsoft 365)\b/i, from: ["software"] },
    { slot: "security", match: /\b(antivirus|internet security|kaspersky|eset|norton|bitdefender)\b/i, from: ["software"] },
    { slot: "stand", match: /\blaptop (stand|riser)|cooling pad\b/i },
    { slot: "audio", match: /\b(earbuds|headset|headphones?)\b/i, from: ["parts-accessories"] },
    { slot: "power", match: /\b(ups|surge|power bank)\b/i },
  ],
};
/** Desktops (not laptops) want a screen and a keyboard rather than a bag. */
const DESKTOP_RULES: SlotRule[] = [
  { slot: "monitor", match: /\bmonitor\b/i, from: ["desktops-monitors"] },
  { slot: "keyboard", match: /\b(keyboard|combo)\b/i, from: ["parts-accessories"] },
  { slot: "mouse", match: /\bmouse\b/i, from: ["parts-accessories"] },
  { slot: "power", match: /\b(ups|uninterrupt\w*|surge)\b/i },
  { slot: "office", match: /\b(office|microsoft 365)\b/i, from: ["software"] },
];
const isDesktop = (p: Product) => /\b(desktops?|all[- ]in[- ]ones?|aio|tower|mini pc|sff|workstation|optiplex|elitedesk|prodesk|thinkcentre|imac)\b/i.test(`${p.name} ${p.categoryName}`) && !/\b(laptop|notebook)\b/i.test(`${p.name} ${p.categoryName}`);

function rulesFor(product: Product): SlotRule[] {
  const kind = productKind(product);
  if (kind === "computer" && isDesktop(product)) return DESKTOP_RULES;
  return KIND_RULES[kind] ?? RULES[product.departmentSlug] ?? [];
}

export interface SetupItem {
  product: Product;
  slot: SetupSlot;
}

const sellable = (p: Product) => availability(p).orderable;
/** Setup items go straight into the cart, so only Deed's own stock (partner items are confirmed first). */
const addable = (p: Product) => p.mode === "new_stocked" && sellable(p);

/** Best-selling first, then cheapest: the safe pick for an add-on. */
const byPopularThenPrice = (now?: number) => (a: Product, b: Product) =>
  (b.soldLast7Days ?? 0) - (a.soldLast7Days ?? 0) || currentPrice(a, now) - currentPrice(b, now);

/** A printer's model tokens, e.g. "L3250", "M404dn": letters then digits. */
function modelTokens(p: Product): string[] {
  return [...p.name.matchAll(/\b([a-z]{1,4}-?\d{3,5}[a-z]{0,3})\b/gi)].map((m) => m[1]!.toLowerCase().replace("-", ""));
}

export function setupFor(product: Product, all: Product[], now?: number, max = 4): SetupItem[] {
  const out: SetupItem[] = [];
  const taken = new Set([product.id]);
  const add = (p: Product | undefined, slot: SetupSlot) => {
    if (!p || taken.has(p.id) || out.length >= max) return;
    taken.add(p.id);
    out.push({ product: p, slot });
  };

  // What the ERP links to this product comes first: it knows what fits.
  for (const id of [...product.addOnIds, ...product.worksWith])
    add(
      all.find((p) => p.id === id && addable(p)),
      "linked",
    );

  // Ink or toner whose name names this printer's model.
  if (product.departmentSlug === "printers-scanners") {
    const tokens = modelTokens(product);
    const ink = all
      .filter(
        (p) => addable(p) && /\b(ink|toner|cartridge|bottle)\b/i.test(`${p.name} ${p.categoryName}`) && p.brand.toLowerCase() === product.brand.toLowerCase(),
      )
      .filter((p) => tokens.some((t) => p.name.toLowerCase().replace(/-/g, "").includes(t)))
      .sort(byPopularThenPrice(now));
    add(ink[0], "ink");
  }

  const kind = productKind(product);
  for (const rule of rulesFor(product)) {
    if (out.length >= max) break;
    if (out.some((i) => i.slot === rule.slot)) continue;
    const pick = all
      .filter((p) => !taken.has(p.id) && addable(p))
      .filter((p) => (!rule.from || rule.from.includes(p.departmentSlug)) && rule.match.test(`${p.name} ${p.categoryName}`))
      // A UPS is "power" for a laptop, not another laptop; and a monitor for a desktop isn't the desktop itself.
      // and never the same kind of thing: no second monitor on a monitor, no laptop on a laptop.
      .filter((p) => (p.departmentSlug !== product.departmentSlug || rule.slot === "monitor" || rule.slot === "arm" || rule.slot === "cable") && (productKind(p) !== kind || kind === "other"))
      .filter((p) => rule.slot !== "monitor" || not(p, /\b(arm|stand|mount|bracket)\b/i))
      .filter((p) => rule.slot !== "power" || not(p, /\b(laptop|notebook|desktop|monitor)\b/i))
      .sort(byPopularThenPrice(now))[0];
    add(pick, rule.slot);
  }
  return out;
}

/** The model part of a name: "HP EliteBook 840 G8 — 16 GB" → "hp elitebook 840 g8". */
const modelOf = (p: Product) =>
  p.name
    .split(/\s+[-–—|,]\s+|\s+\(/)[0]!
    .toLowerCase()
    .trim();

/**
 * Alternatives to this product: other builds of the same model first, then the
 * same category near its price, then the same department. Only things that can
 * be bought now.
 */
export function relatedTo(product: Product, all: Product[], now?: number, max = 8): Product[] {
  const price = currentPrice(product, now);
  const model = modelOf(product);
  const score = (p: Product) => {
    const gap = Math.abs(currentPrice(p, now) - price) / Math.max(price, 1);
    return (
      (modelOf(p) === model ? 0 : 10) +
      (p.categorySlug === product.categorySlug ? 0 : 3) +
      (p.brand.toLowerCase() === product.brand.toLowerCase() ? 0 : 1) +
      Math.min(gap, 2) * 2
    );
  };
  // Other tested units of this same renewed model are picked on its own page, and the rest show one card per model.
  const own = modelKey(product);
  const kind = productKind(product);
  const inputType = (name: string) => {
    if (/\b(backlit|backlight|replacement|internal|spare)\b/i.test(name)) return "part";
    if (/\bkeyboard\b/i.test(name)) return /\b(mouse|combo)\b/i.test(name) ? "combo" : "keyboard";
    return "mouse";
  };
  return oneCardPerModel(all.filter((p) => {
    if (p.id === product.id || p.departmentSlug !== product.departmentSlug || !sellable(p) || modelKey(p) === own) return false;
    if (kind === "other") return p.categorySlug === product.categorySlug;
    if (productKind(p) !== kind) return false;
    return kind !== "input" || (inputType(product.name) !== "part" && inputType(p.name) === inputType(product.name));
  }), now)
    .filter((p) => {
      const gap = Math.abs(currentPrice(p, now) - price) / Math.max(price, 1);
      return modelOf(p) === model || gap <= 0.5;
    })
    .map((p) => ({ p, s: score(p) }))
    .sort((a, b) => a.s - b.s)
    .slice(0, max)
    .map(({ p }) => p);
}
