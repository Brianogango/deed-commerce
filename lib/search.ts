import type { MenuDepartment, Product } from "./erp/types";
import { choiceCount } from "./choices";
import { availability, conditionLabel, currentPrice, oneCardPerModel, productHref, smallPhoto, sortProducts } from "./catalog";
import { isStandin } from "./standin";

/**
 * Store search (A1.6). The query is read into words and a price the customer can see and remove;
 * only real catalogue products come back. On top of plain matching:
 *
 * - spelling slips are corrected against the catalogue's own words ("elitebok" → "elitebook"),
 * - a few shop words find their usual names ("cctv" finds cameras and recorders, "router" mesh Wi-Fi),
 * - the main product ranks above its parts and supplies ("printer" shows printers before ink,
 *   "laptop under 30000" laptops before laptop stands and memory).
 */

export interface SearchInterpretation {
  terms: string[];
  maxPrice?: number;
  chips: { label: string; removeQuery: string }[];
}

const STOP = new Set(["a", "an", "the", "for", "my", "with", "and", "of", "to", "in", "on", "i", "need", "want", "looking", "buy", "cheap", "best", "good", "new"]);

/** Lower case, with the spellings people mix up made one: "Wi-Fi" → "wifi", "16 GB" → "16gb". */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/wi[\s-]?fi/g, "wifi")
    .replace(/(\d+)\s+(gb|tb)\b/g, "$1$2")
    .replace(/[’']/g, "");
}

/** Plural to singular for matching: "laptops" → "laptop", "batteries" → "battery". Short words and "-ss" stay. */
function singular(t: string): string {
  if (t.length <= 3 || /\d/.test(t)) return t;
  if (t.endsWith("ies")) return `${t.slice(0, -3)}y`;
  if (/(ches|shes|xes|sses)$/.test(t)) return t.slice(0, -2);
  if (t.endsWith("s") && !t.endsWith("ss") && !t.endsWith("us")) return t.slice(0, -1);
  return t;
}

/**
 * Turns a plain-words query into structured filters the customer can see and
 * correct (A1.6). Only real catalogue products match; nothing is invented.
 */
export function interpretQuery(raw: string): SearchInterpretation {
  let q = normalize(raw.trim());
  let maxPrice: number | undefined;
  const price = q.match(/(?:under|below|less than|max|upto|up to|within)\s*(?:kes|ksh|sh)?\s*([\d,.]+)\s*(k)?/);
  let rawWithoutPrice = raw;
  if (price) {
    const n = Number(price[1]!.replace(/,/g, ""));
    maxPrice = price[2] ? n * 1000 : n;
    q = q.replace(price[0], " ");
    const rawPrice = raw.match(/(?:under|below|less than|max|upto|up to|within)\s*(?:kes|ksh|sh)?\s*[\d,.]+\s*k?/i);
    if (rawPrice) rawWithoutPrice = raw.replace(rawPrice[0], " ").replace(/\s+/g, " ").trim();
  }
  const terms = [
    ...new Set(
      q
        .split(/[^a-z0-9.]+/)
        .map((t) => t.replace(/\.$/, ""))
        .filter((t) => t.length > 1 && !STOP.has(t)),
    ),
  ];

  const chips: SearchInterpretation["chips"] = [];
  if (maxPrice) chips.push({ label: `Under KES ${maxPrice.toLocaleString("en-KE")}`, removeQuery: rawWithoutPrice });
  for (const t of terms) {
    const rest = normalize(raw)
      .replace(new RegExp(`\\b${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i"), "")
      .replace(/\s+/g, " ")
      .trim();
    chips.push({ label: t, removeQuery: rest });
  }
  return { terms, maxPrice, chips };
}

/** Lower-case text a product can be found by (name, maker, category, department, specs, condition, grade). */
export function haystack(p: Product): string {
  return normalize(
    [
      p.name,
      p.brand,
      p.categoryName,
      p.departmentSlug.replace(/-/g, " "),
      conditionLabel(p),
      p.keySpecs.join(" "),
      Object.values(p.attributes).join(" "),
      p.specs.map((s) => s.value).join(" "),
      p.unit ? `grade ${p.unit.passport.grade}` : "",
    ].join(" "),
  );
}

/** Shop words and the names products are usually listed under. Matched against names and categories only. */
const SYNONYMS: Record<string, string[]> = {
  // Not "security": that is also antivirus ("Kaspersky Internet Security").
  cctv: ["camera", "dvr", "nvr", "surveillance"],
  camera: ["cctv", "webcam"],
  router: ["mesh", "access point", "wifi system"],
  notebook: ["laptop"],
  laptop: ["notebook"],
  ram: ["memory", "sodimm", "dimm"],
  memory: ["ram", "sodimm"],
  ssd: ["solid state", "nvme"],
  charger: ["adapter", "power supply"],
  adapter: ["charger"],
  ups: ["back-ups", "power backup"],
  desktop: ["tower", "sff", "all-in-one"],
  // Not "display": laptop and tablet names say "14\" FHD Display", so "monitor" found them. Monitors are found by their category.
  mouse: ["mice"],
  bag: ["backpack", "sleeve"],
};

/**
 * Words that make a product a part, supply or add-on of something else. When a query doesn't ask for
 * one ("elitebook", "printer"), products named with one rank below the main product.
 */
const PART_WORDS = [
  "battery", "charger", "adapter", "ink", "toner", "cartridge", "drum", "ribbon", "bottle", "sleeve", "bag", "backpack",
  "stand", "keyboard", "screen", "panel", "memory", "ram", "sodimm", "ssd", "hdd", "cable", "case", "cover", "skin",
  "hinge", "fan", "dock", "docking", "mouse", "replacement", "spare", "part", "protector", "cleaning", "paper", "lens",
  "motherboard", "mainboard", "board", "lcd", "assembly", "bezel", "palmrest", "palm rest", "heatsink", "speaker", "touchpad",
  "connector", "flex", "caddy", "bracket", "housing", "jack", "pin",
];
const PART_RE = new RegExp(`\\b(${PART_WORDS.join("|")})s?\\b`);

interface Indexed {
  p: Product;
  all: string;
  name: string;
  strong: string;
}

const indexCache = new WeakMap<Product[], { items: Indexed[]; vocab: Map<string, number> }>();

function indexOf(products: Product[]) {
  let idx = indexCache.get(products);
  if (idx) return idx;
  const items = products.map((p) => {
    const name = normalize(p.name);
    return { p, all: haystack(p), name, strong: `${name} ${normalize(p.brand)} ${normalize(p.categoryName)} ${p.departmentSlug.replace(/-/g, " ")}` };
  });
  // The catalogue's own words, with how many products use them, for spelling corrections and suggestions.
  const vocab = new Map<string, number>();
  for (const it of items) for (const w of new Set(it.strong.split(/[^a-z0-9]+/))) if (w.length >= 3 && /[a-z]/.test(w)) vocab.set(w, (vocab.get(w) ?? 0) + 1);
  idx = { items, vocab };
  indexCache.set(products, idx);
  return idx;
}

/** Optimal string alignment distance (Levenshtein plus swapped neighbours, "teh" → "the"), capped. */
export function editDistance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
      rowMin = Math.min(rowMin, v);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length]![b.length]!;
}

/** The catalogue word a slip most likely meant: one edit for short words, two from eight letters. */
function correct(term: string, vocab: Map<string, number>): string | undefined {
  if (term.length < 4 || /\d/.test(term)) return undefined;
  const allowed = term.length >= 8 ? 2 : 1;
  let best: { w: string; d: number; n: number } | undefined;
  for (const [w, n] of vocab) {
    if (Math.abs(w.length - term.length) > allowed) continue;
    const d = editDistance(term, w, allowed);
    if (d > allowed) continue;
    if (!best || d < best.d || (d === best.d && n > best.n)) best = { w, d, n };
  }
  return best?.w;
}

/** The spellings a term can be found under: itself, its singular, and its shop synonyms. */
function alternatives(term: string): { any: string[]; strongOnly: string[] } {
  const s = singular(term);
  return { any: [...new Set([term, s])], strongOnly: SYNONYMS[s] ?? SYNONYMS[term] ?? [] };
}

function termMatch(it: Indexed, term: string): 0 | 1 | 2 | 3 {
  const { any, strongOnly } = alternatives(term);
  if (any.some((a) => it.name.includes(a))) return 3;
  if (any.some((a) => it.strong.includes(a)) || strongOnly.some((a) => it.strong.includes(a))) return 2;
  if (any.some((a) => it.all.includes(a))) return 1;
  return 0;
}

export interface SearchOutcome {
  interpretation: SearchInterpretation;
  /** Ranked, one entry per listing (lists group them with oneCardPerModel). */
  results: Product[];
  /** When a word was corrected: what was typed and what was searched for instead. */
  corrected?: { from: string; to: string };
}

/** Departments a word names ("laptop" → laptops, "printer" → printers-scanners), from the menu or the products. */
function intentDepartments(terms: string[], items: Indexed[]): Set<string> {
  const out = new Set<string>();
  for (const t of terms) {
    const s = singular(t);
    if (s.length < 3) continue;
    for (const it of items) {
      const dept = it.p.departmentSlug.replace(/-/g, " ");
      const cat = normalize(it.p.categoryName);
      // A category named after a model ("EliteBook batteries") doesn't make its parts what the shopper is after.
      if (new RegExp(`\\b${s}`).test(dept) || (new RegExp(`\\b${s}s?\\b`).test(cat) && !PART_RE.test(cat))) out.add(it.p.departmentSlug);
    }
  }
  return out;
}

// A part named for the machine it fits ("Battery for Lenovo ThinkPad T480"). Narrower than PART_RE, which
// also holds RAM, SSD and keyboard: words every laptop's own name carries ("8GB RAM, 256GB SSD", "No Keyboard").
const PART_NAME_RE = /\b(batter(y|ies)|charger|adapter|replacement|spare|hinges?|docking station|dock|sleeve|backpack|laptop bag|screen protector|motherboard|lcd screen|cooling fan)\b/;
const CPU_RE = /\b(core|i[3579]|ryzen|celeron|pentium|athlon|xeon|m[123]|snapdragon|atom)\b/;

/** A computer, not something for one: it has a processor, and neither its name nor its category says part. */
export function isComputer(p: Product): boolean {
  const name = normalize(p.name);
  if (PART_NAME_RE.test(name) || PART_RE.test(normalize(p.categoryName))) return false;
  return Boolean(p.attributes.processor) || CPU_RE.test(name);
}

const laptopTerms = new Set(["laptop", "notebook", "thinkpad", "elitebook", "probook", "latitude", "zbook", "macbook", "ideapad", "vivobook", "inspiron", "pavilion", "yogabook"]);
const wantsParts = (terms: string[]) => terms.some((t) => PART_RE.test(singular(t)) || PART_RE.test(t) || t === "betri");
export function wantsLaptop(terms: string[]): boolean {
  return !wantsParts(terms) && terms.some((t) => laptopTerms.has(singular(t)));
}

export function runSearch(products: Product[], raw: string, now?: number): SearchOutcome {
  const interpretation = interpretQuery(raw);
  // The Business menu links to a choice of families, not four required words.
  const families = ["thinkpad", "elitebook", "latitude", "probook"];
  if (interpretation.terms.join(" ") === families.join(" ")) {
    // Computers only: a battery or charger "for ThinkPad" filed under Laptops isn't a business laptop.
    const matches = products.filter((p) => p.departmentSlug === "laptops" && isComputer(p) &&
      (!interpretation.maxPrice || currentPrice(p, now) <= interpretation.maxPrice) &&
      families.some((family) => normalize(p.name).includes(family)));
    return { interpretation, results: sortProducts(matches, "best", now) };
  }
  const { items, vocab } = indexOf(products);
  const { maxPrice } = interpretation;

  // Spelling: a word no product carries is swapped for the catalogue word it most likely meant.
  let corrected: SearchOutcome["corrected"];
  const terms = interpretation.terms.map((t) => {
    if (items.some((it) => termMatch(it, t) > 0)) return t;
    const fix = correct(t, vocab);
    if (!fix) return t;
    corrected = { from: corrected ? `${corrected.from} ${t}` : t, to: corrected ? `${corrected.to} ${fix}` : fix };
    return fix;
  });
  if (corrected) {
    let q = normalize(raw);
    for (let i = 0; i < terms.length; i++) if (terms[i] !== interpretation.terms[i]) q = q.replace(interpretation.terms[i]!, terms[i]!);
    corrected = { from: raw.trim(), to: q.trim() };
  }

  // Words the catalogue doesn't know ("for my daughter") are ignored, but if most of
  // the query is unknown ("macbook pro m3"), we show nothing rather than near-misses.
  const known = terms.filter((t) => items.some((it) => termMatch(it, t) > 0));
  const unknown = terms.length - known.length;
  if (unknown > known.length) return { interpretation, results: [], corrected };
  if (!known.length && !maxPrice) return { interpretation, results: [], corrected };

  const intents = intentDepartments(known, items);
  const asksForPart = wantsParts(terms);
  const laptopQuery = wantsLaptop(terms);
  const scored: { p: Product; score: number; part: boolean }[] = [];
  for (const it of items) {
    if (laptopQuery && (it.p.departmentSlug !== "laptops" || !isComputer(it.p) || (maxPrice && !availability(it.p).orderable))) continue;
    if (maxPrice && currentPrice(it.p, now) > maxPrice) continue;
    let score = 0;
    let ok = true;
    let allInName = known.length > 0;
    for (const t of known) {
      const m = termMatch(it, t);
      if (!m) {
        ok = false;
        break;
      }
      score += m === 3 ? 10 : m === 2 ? 6 : 2;
      if (m !== 3) allInName = false;
    }
    if (!ok) continue;
    if (allInName) score += 6;
    if (intents.has(it.p.departmentSlug)) score += 20;
    // The main product above its parts: a battery for an EliteBook ranks under the EliteBooks.
    const part = !asksForPart && (PART_RE.test(it.name) || (it.p.departmentSlug === "parts-accessories" && !intents.has("parts-accessories")));
    if (!asksForPart && PART_RE.test(it.name)) score -= 18;
    if (part) score -= 6;
    scored.push({ p: it.p, score, part });
  }

  // Ties keep the store's "best value" order: deals, collect today, rating.
  const bestOrder = new Map(sortProducts(scored.map((s) => s.p), "best", now).map((p, i) => [p.id, i]));
  const sellable = (p: Product) => (availability(p).orderable ? 0 : 1);
  // Main products first, then parts and supplies; within each, what can be bought before what is sold out, so
  // "printer" with every printer sold out still shows printers (to be told when they're back) before ink.
  scored.sort((a, b) => Number(a.part) - Number(b.part) || sellable(a.p) - sellable(b.p) || b.score - a.score || bestOrder.get(a.p.id)! - bestOrder.get(b.p.id)!);
  return { interpretation: { ...interpretation, terms }, results: scored.map((s) => s.p), corrected };
}

/** Kept for callers that already have an interpretation. */
export function searchProducts(products: Product[], interpretation: SearchInterpretation, now?: number): Product[] {
  const raw = [...interpretation.terms, interpretation.maxPrice ? `under ${interpretation.maxPrice}` : ""].join(" ");
  return runSearch(products, raw, now).results;
}

// ---------------------------------------------------------------- suggestions while typing

export interface Suggestions {
  query: string;
  corrected?: string;
  categories: { name: string; href: string; count: number }[];
  products: { id: string; name: string; href: string; price: number; image?: string; note: string; /** One exact item, orderable: can go straight into the cart (checkout's "Forgot something?"). */ addable: boolean }[];
}

/**
 * Suggestions as the customer types: departments and categories whose names match, and the top products
 * for the words so far (the last word may be unfinished: "eliteb" looks for "elitebook").
 */
export function suggest(products: Product[], departments: MenuDepartment[], raw: string, now?: number): Suggestions {
  const q = raw.slice(0, 80).trim();
  const out: Suggestions = { query: q, categories: [], products: [] };
  if (q.length < 2) return out;
  const { vocab } = indexOf(products);

  let outcome = runSearch(products, q, now);
  if (!outcome.results.length) {
    // Finish the last word from the catalogue's words: "thinkp" → "thinkpad".
    const words = normalize(q).split(/\s+/);
    const last = words.at(-1) ?? "";
    if (last.length >= 2) {
      const done = [...vocab.entries()].filter(([w]) => w.startsWith(last) && w !== last).sort((a, b) => b[1] - a[1])[0]?.[0];
      if (done) outcome = runSearch(products, [...words.slice(0, -1), done].join(" "), now);
    }
  }
  if (outcome.corrected) out.corrected = outcome.corrected.to;

  const terms = normalize(q).split(/[^a-z0-9]+/).filter((t) => t.length >= 2 && !STOP.has(t)).map(singular);
  const seen = new Set<string>();
  for (const d of departments) {
    if (d.kind !== "products") continue;
    const name = normalize(`${d.name} ${d.navLabel}`);
    if (terms.some((t) => name.split(/[^a-z0-9]+/).some((w) => w.startsWith(t))) && !seen.has(d.slug)) {
      seen.add(d.slug);
      out.categories.push({ name: d.name, href: `/c/${d.slug}`, count: d.count });
    }
    for (const c of d.categories) {
      const cn = normalize(c.name);
      if (terms.some((t) => cn.split(/[^a-z0-9]+/).some((w) => w.startsWith(t))) && !seen.has(`${d.slug}/${c.slug}`)) {
        seen.add(`${d.slug}/${c.slug}`);
        out.categories.push({ name: c.name, href: `/c/${d.slug}?category=${encodeURIComponent(c.slug)}`, count: c.count });
      }
    }
  }
  out.categories = out.categories.slice(0, 4);

  out.products = oneCardPerModel(
    outcome.results.filter((p) => availability(p).orderable || availability(p).askForPrice),
    now,
  )
    .slice(0, 6)
    .map((p) => ({
      id: p.id,
      name: p.unit ? p.name.split(" — ")[0]! : (p.choices?.name ?? p.name),
      href: productHref(p),
      price: currentPrice(p, now),
      // Not a stand-in drawing: those are product-kind pictures, not this product.
      image: smallPhoto(p.images.find((i) => !isStandin(i))?.url),
      note: p.choices ? choiceCount(p.choices) : p.configsOfModel ? `${p.configsOfModel} options` : p.unitsOfModel && p.unitsOfModel > 1 ? `${p.unitsOfModel} units` : conditionLabel(p),
      addable: !p.choices && !p.configsOfModel && !(p.unitsOfModel && p.unitsOfModel > 1) && availability(p).orderable,
    }));
  return out;
}
