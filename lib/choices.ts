import type { Product } from "./erp/types";

/**
 * Items that differ only by colour or length: "Logitech M171 Wireless Mouse - Black / Blue / Red", "Cat6 cable
 * 2m / 8m / 15m". In the ERP each is its own product, with its own part number, stock and price. The store shows
 * one card for them and lets the customer choose on the product page. Read from the names, so nobody links
 * them by hand and a new colour on a price list joins the others by itself.
 */

const COLOURS = "black|white|gr[ae]y|blue|red|green|pink|rose|graphite|charcoal|silver|gold(?:en)?|purple|violet|yellow|cyan|magenta|lilac|lavender|beige|orange|brown|burgundy|teal|navy|ivory|cream|turquoise|mint";
const SHADES = "matte|midnight|moonlight|dusty|celadon|raven|tonal|off|swift|mid|dark|light|deep|space|sky|navy|cherry|photo|pearl|warm|cool|jet|ocean|royal|army|forest|blue|rose";
/** Not after these: "Blue Pin adapter", "Red switches", "Black & White printer" name a part or a kind, not a finish. */
const NOT_A_FINISH = "(?!\\s*[-]?\\s*(?:pin|pins|switch(?:es)?|light|ray|tooth|tick|label|&|and\\b))";
const COLOUR = new RegExp(`\\b(?:(?:${SHADES})[- ]){0,2}(?:${COLOURS})\\b${NOT_A_FINISH}(?:\\s+colou?r\\b)?`, "i");
const LENGTH = /\b(\d+(?:\.\d+)?)\s?(m|mtrs?|met(?:er|re)s?|cm|ft)\b/i;
/** A length is a choice on something sold by length; elsewhere "10m" is a range or a cord on a gadget. */
const SOLD_BY_LENGTH = /\b(cables?|cords?|leads?|patch|extension|trunking|hdmi|vga|displayport|ethernet)\b/i;
/** Drives and power supplies use colour names for product lines (WD Red, WD Purple, 80 Plus Gold): never choices. */
const COLOUR_IS_A_LINE = /\b(wd|western digital|seagate|hdd|ssd|hard ?drives?|80 ?\+|80 plus|psu|xeon|surveillance)\b/i;

export interface Choice {
  /** "Swift Grey", or none. */
  colour?: string;
  /** "2 m", or none. */
  length?: string;
  /** The item without its colour, length and part number: the same for every choice. */
  name: string;
  /** `name`, for comparing. */
  key: string;
}

const title = (s: string) => s.toLowerCase().replace(/(^|[\s-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());

/**
 * A trailing manufacturer part number differs per colour ("- 910-004424", "- W2071A"), so it goes. A short
 * model code ("- MU105") is the same for every colour and tells two models apart, so it stays.
 */
function withoutPartNumber(name: string): string {
  // The dash has a space on one side at least, so "910-004424" is one number, not a name and a number.
  const m = name.match(/^(.*\S)(?:\s+[-–—]\s*|[-–—]\s+)([A-Z0-9][A-Z0-9\-/.]*\d[A-Z0-9\-/.]*)\s*$/i);
  if (!m || /^[A-Z]{1,3}\d{2,4}$/i.test(m[2]!) || /^\d+(\.\d+)?\s?(m|cm|ft|ml|gb|tb)$/i.test(m[2]!)) return name;
  return m[1]!;
}

const tidy = (s: string) =>
  s
    .replace(/\(\s*\)/g, " ")
    .replace(/\s+/g, " ")
    .replace(/(?:\s*[-–—,|]\s*){2,}/g, " - ")
    .replace(/^[\s\-–—,|]+|[\s\-–—,|]+$/g, "")
    .replace(/\s+,/g, ",")
    .trim();

// Lists ask for the same names over and over (every card, count and search): each is read once.
const read = new Map<string, Choice | null>();

/** What makes this item one choice of several, or null when its name has no colour or length. */
export function choiceOf(p: Pick<Product, "name" | "mode">): Choice | null {
  if (p.mode === "deed_renewed") return null;
  const known = read.get(p.name);
  if (known !== undefined) return known;
  if (read.size > 5000) read.clear();
  const c = readChoice(p.name);
  read.set(p.name, c);
  return c;
}

function readChoice(full: string): Choice | null {
  let rest = withoutPartNumber(full.trim());
  let colour: string | undefined;
  let length: string | undefined;
  if (SOLD_BY_LENGTH.test(rest)) {
    const m = rest.match(LENGTH);
    if (m) {
      const unit = /^c/i.test(m[2]!) ? "cm" : /^f/i.test(m[2]!) ? "ft" : "m";
      length = `${Number(m[1])} ${unit}`;
      rest = rest.replace(m[0], " ");
    }
  }
  if (!COLOUR_IS_A_LINE.test(rest)) {
    const m = rest.match(COLOUR);
    if (m) {
      colour = title(m[0].replace(/\s+colou?r$/i, "").replace(/\s+/g, " ").trim()).replace(/\bGray\b/, "Grey").replace(/\bGolden\b/, "Gold");
      rest = rest.replace(m[0], " ");
    }
  }
  if (!colour && !length) return null;
  const name = tidy(rest);
  // What is left has to name a thing ("Black", "2m" alone would join unrelated items).
  if (name.split(/\s+/).filter((w) => /[a-z]{2,}/i.test(w)).length < 2) return null;
  return { colour, length, name, key: name.toLowerCase().replace(/[^a-z0-9.]+/g, "") };
}

export interface ChoiceSet {
  /** What the choices differ by, for the heading and the card: "4 colours", "3 lengths". */
  by: "colour" | "length" | "both";
  items: Array<{ product: Product; label: string; colour?: string }>;
}

const metres = (l?: string) => (l ? parseFloat(l) * (l.endsWith("cm") ? 0.01 : l.endsWith("ft") ? 0.3048 : 1) : 0);

/**
 * The choices among products of one item: one entry per colour and length. Null when there is nothing to choose.
 * Two products with the same choice (one Deed holds, one ordered in) show once: `better` says which.
 */
export function choicesAmong(products: Product[], better: (a: Product, b: Product) => number): ChoiceSet | null {
  const rows = products.flatMap((product) => {
    const c = choiceOf(product);
    return c ? [{ product, c }] : [];
  });
  const colours = new Set(rows.map((r) => r.c.colour ?? ""));
  const lengths = new Set(rows.map((r) => r.c.length ?? ""));
  if (colours.size < 2 && lengths.size < 2) return null;
  const by = colours.size > 1 && lengths.size > 1 ? "both" : colours.size > 1 ? "colour" : "length";
  const seen = new Map<string, { product: Product; label: string; colour?: string; c: Choice }>();
  for (const { product, c } of rows) {
    const label = (by === "colour" ? c.colour : by === "length" ? c.length : [c.colour, c.length].filter(Boolean).join(" · ")) || "Standard";
    const had = seen.get(label);
    if (!had || better(product, had.product) < 0) seen.set(label, { product, label, colour: c.colour, c });
  }
  const items = [...seen.values()].sort((a, b) => (a.c.colour ?? "").localeCompare(b.c.colour ?? "") * (by === "both" ? 1 : 0) || metres(a.c.length) - metres(b.c.length) || a.label.localeCompare(b.label));
  return items.length > 1 ? { by, items: items.map(({ product, label, colour }) => ({ product, label, ...(colour ? { colour } : {}) })) } : null;
}

const HEX: Array<[RegExp, string]> = [
  [/black|graphite|charcoal|raven/i, "#1c1c1e"], [/off.?white|ivory|cream|beige/i, "#efe8da"], [/white/i, "#ffffff"],
  [/silver/i, "#c9ccd1"], [/gr[ae]y/i, "#8a8d93"], [/navy|midnight/i, "#1d2a50"], [/cyan|turquoise|teal/i, "#00aeef"], [/blue/i, "#2f6fd6"],
  [/magenta/i, "#d6218f"], [/rose|pink/i, "#eab3bd"], [/burgundy|red/i, "#c62f35"], [/green|mint/i, "#6fae83"], [/yellow/i, "#f3d024"],
  [/gold/i, "#d8b56a"], [/purple|violet|lilac|lavender/i, "#8d6fc0"], [/orange/i, "#ef8432"], [/brown/i, "#7a5540"],
];

/** The dot beside a colour's name. It shows the product's own colour, so it is not a brand colour. */
export function swatch(colour: string | undefined): string | undefined {
  return colour ? HEX.find(([re]) => re.test(colour))?.[1] : undefined;
}

/** "4 colours", "3 lengths", "6 choices": what a card or a search row says. */
export function choiceCount(c: { by: ChoiceSet["by"]; count: number }, lang: "en" | "sw" = "en"): string {
  if (lang === "sw") return c.by === "colour" ? `Rangi ${c.count}` : c.by === "length" ? `Urefu ${c.count}` : `Chaguo ${c.count}`;
  return `${c.count} ${c.by === "colour" ? "colours" : c.by === "length" ? "lengths" : "choices"}`;
}
