import type { Product, Spec } from "@/lib/erp/types";
import { keyFeatures } from "@/lib/key-features";

/**
 * The product page's spec sheet: the key specs a buyer compares first (processor, memory, storage,
 * display, graphics, operating system), then everything else. Taken from the ERP's structured
 * specifications first; what's missing there is read from the ERP's description, which for many
 * products is one long comma-separated list ("…with Intel Core Ultra 7 255H, 16GB DDR5 RAM, 1TB SSD…").
 * Nothing is invented: every value is a piece of what the ERP sent.
 */
/** A computer's key specs; other kinds of product have their own (lib/key-features.ts). */
export type KeySpecKind = "processor" | "memory" | "storage" | "display" | "graphics" | "os" | (string & {});

export interface KeySpec {
  kind: KeySpecKind;
  label: string;
  value: string;
}

export interface SpecSheet {
  key: KeySpec[];
  /** The rest of the structured specs, then the description's other points (ports, finish, battery…). */
  more: Spec[];
  /** Description points that aren't key specs and aren't already in `more`, in the ERP's order. */
  features: string[];
  /**
   * The description to show as prose under "About this product", or null when it would only repeat
   * the page: a spec list (already split into the rows above) or a line that is just the name and specs.
   */
  about: string | null;
}

const KINDS: { kind: KeySpecKind; label: string; labels: RegExp; text: RegExp }[] = [
  { kind: "processor", label: "Processor", labels: /^(processor|cpu|chip(set)?)$/i, text: /\b(intel|amd|core\s*(ultra|i\d)|ryzen|celeron|pentium|xeon|athlon|snapdragon|apple m\d|mediatek)\b/i },
  { kind: "memory", label: "Memory", labels: /^(memory|ram|system memory)$/i, text: /\b(\d+\s*gb\b.*\b(ram|ddr\d|lpddr\d\w*|memory)|(ram|memory)\b.*\d+\s*gb)\b/i },
  { kind: "storage", label: "Storage", labels: /^(storage|hard drive|hdd|ssd|disk|primary storage)$/i, text: /\b(\d+\s*(gb|tb)\b.*\b(ssd|hdd|nvme|emmc|storage|hard drive)|(ssd|nvme|hdd)\b.*\d+\s*(gb|tb))\b/i },
  { kind: "display", label: "Display", labels: /^(display|screen|screen size|display size)$/i, text: /(\d{2}(\.\d)?\s*(-?\s*inch|"|”|in\b)|\b(display|screen|fhd|qhd|uhd|oled|ips|full hd|\d{3,4}\s*x\s*\d{3,4})\b)/i },
  { kind: "graphics", label: "Graphics", labels: /^(graphics|gpu|graphics card|video card)$/i, text: /\b(nvidia|geforce|rtx|gtx|quadro|radeon|arc graphics|iris|uhd graphics|graphics|gpu)\b/i },
  { kind: "os", label: "Operating system", labels: /^(operating system|os)$/i, text: /\b(windows\s*\d+|chrome\s*os|macos|freedos|ubuntu|linux)\b/i },
];

/** Labels the page already shows elsewhere (summary tiles, brand line). */
const SHOWN_ELSEWHERE = /^(warranty|condition|brand)$/i;

/** Splits a description into its points at top-level commas, semicolons and a final "and" (not inside brackets). */
export function descriptionPoints(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  const flat = text.replace(/\s+/g, " ");
  for (let i = 0; i < flat.length; i++) {
    const ch = flat[i]!;
    if (ch === "(" || ch === "[") depth++;
    if (ch === ")" || ch === "]") depth = Math.max(0, depth - 1);
    // "HP OmniBook X 16 - Intel Core Ultra 7 256V -16GB RAM - 1TB SSD": a spaced dash separates points too
    // (not "16-inch" or "60-144 Hz", which have no space before the dash).
    const dash = ch === " " && (flat[i + 1] === "-" || flat[i + 1] === "–") && /\S/.test(flat[i + 2] === " " ? (flat[i + 3] ?? "") : (flat[i + 2] ?? ""));
    if (depth === 0 && (ch === "," || ch === ";" || ch === "\n" || dash)) {
      out.push(cur);
      cur = "";
      if (dash) i += flat[i + 2] === " " ? 2 : 1;
    } else cur += ch;
  }
  out.push(cur);
  return out
    .flatMap((p) => p.split(/^\s*and\s+|\s+and\s+(?=1-year|\d+-year|\d+\s*(year|month)s?\b.*warranty)/i))
    .map((p) => (p ?? "").trim().replace(/^and\s+/i, "").replace(/\.$/, "").trim())
    .filter((p) => p.length > 1);
}

/** "HP OMEN Gaming Laptop 16-am0073dx with Intel Core Ultra 7 255H up to 5.1GHz" → "Intel Core Ultra 7 255H up to 5.1GHz". */
function dropLeadIn(point: string): string {
  const m = point.match(/^.{0,80}?\bwith\s+(.+)$/i);
  return m ? m[1]! : point;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function specSheet(product: Pick<Product, "specs" | "description"> & { name?: string; categoryName?: string; departmentSlug?: string }): SpecSheet {
  // Monitors, printers, routers, cameras, UPSs…: their own key features, read from the rows, name and description.
  const own = keyFeatures(product);
  if (own.length) return otherSheet(product, own);
  const key: KeySpec[] = [];
  const usedLabels = new Set<string>();
  for (const k of KINDS) {
    const s = product.specs.find((x) => k.labels.test(x.label.trim()));
    if (s) {
      key.push({ kind: k.kind, label: k.label, value: s.value });
      usedLabels.add(s.label);
    }
  }

  const features: string[] = [];
  const all = product.description ? descriptionPoints(product.description) : [];
  // A short description, or one written in sentences ("A new, sealed laptop. Manufacturer warranty…"),
  // is prose, not a spec list.
  const prose = all.length < 2 || /[.!?]\s+[A-Z]/.test(product.description ?? "");
  const points = prose ? [] : all;
  points.forEach((raw, i) => {
    const point = i === 0 ? dropLeadIn(raw) : raw;
    if (/\bwarranty\b/i.test(point)) return; // the warranty tile says it, from the ERP's warranty field
    const kind = KINDS.find((k) => k.text.test(point));
    if (kind && !key.some((x) => x.kind === kind.kind)) {
      key.push({ kind: kind.kind, label: kind.label, value: cap(point) });
      return;
    }
    // The opening point is often just the product's name, which the page already shows.
    if (i === 0 && point === raw && points.length > 1) return;
    if (!kind) features.push(cap(point));
  });
  key.sort((a, b) => KINDS.findIndex((k) => k.kind === a.kind) - KINDS.findIndex((k) => k.kind === b.kind));

  const more = product.specs.filter((s) => !usedLabels.has(s.label) && !SHOWN_ELSEWHERE.test(s.label.trim()));
  const about = product.description && prose && addsSomething(product.description, [product.name ?? "", ...key.map((k) => k.value), ...more.map((m) => m.value)]) ? product.description.trim() : null;
  return { key, more, features, about };
}

/** "16 GB" and "16GB" are the same word here. */
const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/(\d)\s+(gb|tb|mb|ghz|hz|w|in|inch)\b/g, "$1$2")
    .split(/[^a-z0-9.]+/)
    .map((w) => w.replace(/^\.+|\.+$/g, ""))
    .filter((w) => w.length > 1);

const FILLER = new Set(["with", "and", "the", "for", "ram", "memory", "storage", "display", "screen", "processor", "inch", "laptop", "new"]);

/** True when the description says something the name and spec rows don't already say. */
function addsSomething(description: string, shown: string[]): boolean {
  const known = new Set(shown.flatMap(words));
  const fresh = new Set(words(description).filter((w) => !known.has(w) && !FILLER.has(w)));
  return fresh.size >= 4;
}

/** The sheet of a product that isn't a computer: its key features, then what else the rows and the description say. */
function otherSheet(product: Pick<Product, "specs" | "description"> & { name?: string }, own: KeySpec[]): SpecSheet {
  const key = own;
  const shown = new Set(key.flatMap((k) => words(k.value)));
  // "Integrated Speakers" is the "Built-in speakers" feature said another way.
  const SAME = new Set(["integrated", "built", "in", "with", "support", "supports"]);
  const covered = (s: string) => words(s).every((w) => shown.has(w) || FILLER.has(w) || SAME.has(w));
  const usedLabels = new Set(key.map((k) => k.label.toLowerCase()));
  const more = product.specs.filter((s) => !usedLabels.has(s.label.trim().toLowerCase()) && !SHOWN_ELSEWHERE.test(s.label.trim()) && !covered(s.value));
  const all = product.description ? descriptionPoints(product.description) : [];
  const prose = all.length < 2 || /[.!?]\s+[A-Z]/.test(product.description ?? "");
  // The name's own points after the model ("Integrated Speakers - Height/Tilt Adjustable - HDMI, VGA") and the
  // description's, less what the key features already say.
  const namePoints = product.name ? descriptionPoints(product.name).slice(1) : [];
  const features = [...new Set([...namePoints, ...(prose ? [] : all.slice(1))].map((x) => cap(x.trim())))]
    .filter((x) => x.length > 1 && !/\bwarranty\b/i.test(x) && !covered(x));
  const about = product.description && prose && addsSomething(product.description, [product.name ?? "", ...key.map((k) => k.value), ...more.map((m) => m.value)]) ? product.description.trim() : null;
  return { key, more, features, about };
}
