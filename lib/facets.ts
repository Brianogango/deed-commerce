/**
 * Filter values for the listing sidebar. The ERP's spec text is typed by hand,
 * so "Intel Core i5, 6th Gen", "Intel Core i5, 6th GEN" and "Core i5-6300U"
 * are the same thing. These turn that text into a few clean values per filter:
 * processor family, generation, memory and storage size.
 */

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : n % 10 === 1 ? "st" : n % 10 === 2 ? "nd" : n % 10 === 3 ? "rd" : "th"}`;

/** "Core i7", "Core Ultra 7", "Ryzen 5", "Celeron", ... or undefined when the text names no known chip. */
export function processorFamily(text: string): string | undefined {
  const s = text.toLowerCase();
  let m: RegExpMatchArray | null;
  if ((m = s.match(/core\s*ultra\s*([3579])/))) return `Core Ultra ${m[1]}`;
  if ((m = s.match(/(?:^|[^a-z0-9])i([3579])(?:[^0-9]|$)/))) return `Core i${m[1]}`;
  if ((m = s.match(/ryzen\s*(?:ai\s*)?([3579])\b/))) return `Ryzen ${m[1]}`;
  if (/ryzen/.test(s)) return "Ryzen";
  if ((m = s.match(/core\s*([3579])\b/))) return `Core ${m[1]}`;
  if (/core\s*2\s*duo/.test(s)) return "Core 2 Duo";
  if ((m = s.match(/core\s*m([357])?/))) return m[1] ? `Core m${m[1]}` : "Core m";
  if ((m = s.match(/(?:apple\s*)?\bm([1-5])\b(?:\s*(pro|max|ultra))?/)) && /apple|\bm[1-5]\b/.test(s) && !/intel|amd/.test(s))
    return `Apple M${m[1]}${m[2] ? ` ${m[2][0]!.toUpperCase()}${m[2].slice(1)}` : ""}`;
  for (const [re, name] of [
    [/celeron/, "Celeron"],
    [/pentium/, "Pentium"],
    [/atom/, "Atom"],
    [/xeon/, "Xeon"],
    [/athlon/, "Athlon"],
    [/snapdragon/, "Snapdragon"],
    [/mediatek/, "MediaTek"],
    [/\ba(?:4|6|8|9|10|12)[- ]?\d{4}/, "AMD A-series"],
  ] as const)
    if (re.test(s)) return name;
  return undefined;
}

/** "12th Gen" for Intel Core chips, from "12th Gen", "Gen 12" or a model number such as i7-1255U. */
export function processorGeneration(text: string): string | undefined {
  const s = text.toLowerCase();
  let m: RegExpMatchArray | null;
  if ((m = s.match(/core\s*ultra\s*[3579]\s*-?\s*(\d)\d\d[a-z]?\b/))) return `Series ${m[1]}`;
  if ((m = s.match(/(\d{1,2})\s*(?:st|nd|rd|th)\s*gen(?:eration)?\b/))) return ordinalGen(Number(m[1]));
  if ((m = s.match(/\bgen(?:eration)?\s*(\d{1,2})\b/))) return ordinalGen(Number(m[1]));
  if ((m = s.match(/\bi[3579]\s*-?\s*(\d{4,5})(?:[a-z]\w*)?\b/))) {
    const model = m[1]!;
    return ordinalGen(model.length === 5 || model.startsWith("1") ? Number(model.slice(0, 2)) : Number(model[0]));
  }
  return undefined;
}

const ordinalGen = (n: number) => (n >= 1 && n <= 15 ? `${ordinal(n)} Gen` : undefined);

/** "8 GB" from "8GB", "8 gb DDR4" or "8". */
export function memorySize(text: string): string | undefined {
  const m = text.toLowerCase().match(/(\d+)\s*(gb|tb)?/);
  if (!m) return undefined;
  const n = Number(m[1]);
  if (m[2] === "tb") return `${n} TB`;
  return n >= 1 && n <= 256 ? `${n} GB` : undefined;
}

/** "512 GB SSD", "1 TB HDD", "256 GB" from free text. */
export function storageSize(text: string): string | undefined {
  const s = text.toLowerCase();
  const m = s.match(/(\d+(?:\.\d+)?)\s*(tb|gb)/);
  if (!m) return undefined;
  let gb = Number(m[1]) * (m[2] === "tb" ? 1024 : 1);
  if (gb === 1000) gb = 1024;
  if (gb === 2000) gb = 2048;
  const size = gb >= 1024 && gb % 1024 === 0 ? `${gb / 1024} TB` : `${Math.round(gb)} GB`;
  const kind = /ssd|nvme|m\.2/.test(s) ? " SSD" : /hdd|hard/.test(s) ? " HDD" : /emmc/.test(s) ? " eMMC" : "";
  return size + kind;
}

/** '14"' from '14 inch', '14.0"' or '35.6 cm (14")'. */
export function screenSize(text: string): string | undefined {
  const m = text.match(/(\d{1,2}(?:\.\d)?)\s*(?:"|”|''|-?\s*inch|in\b)/i);
  if (!m) return undefined;
  const n = Number(m[1]);
  return n >= 7 && n <= 34 ? `${Number.isInteger(n) ? n : n.toFixed(1).replace(/\.0$/, "")}"` : undefined;
}

/** Bytes-ish weight for ordering sizes: "512 GB" before "1 TB". */
export function sizeRank(value: string): number {
  const m = value.match(/(\d+(?:\.\d+)?)\s*(tb|gb|")/i);
  if (!m) return Number.MAX_SAFE_INTEGER;
  return Number(m[1]) * (m[2]!.toLowerCase() === "tb" ? 1024 : 1);
}

export interface FacetDef {
  id: string;
  label: string;
  /** Order in the sidebar; lower first. */
  rank: number;
  sort: "alpha" | "size" | "generation" | "fixed";
  /** For "fixed": the values in the order they are shown. */
  order?: readonly string[];
}

export const FACET_DEFS: Record<string, FacetDef> = {
  // What the item is (lib/kinds.ts): routers before which router.
  kind: { id: "kind", label: "Type", rank: -1, sort: "alpha" },
  condition: { id: "condition", label: "Condition", rank: 0, sort: "fixed", order: ["Renewed", "New", "Refurbished"] },
  grade: { id: "grade", label: "Grade", rank: 1, sort: "alpha" },
  battery: { id: "battery", label: "Battery health", rank: 2, sort: "fixed", order: ["90% or more", "80–89%", "Under 80%"] },
  processor: { id: "processor", label: "Processor", rank: 10, sort: "alpha" },
  generation: { id: "generation", label: "Generation", rank: 11, sort: "generation" },
  memory: { id: "memory", label: "Memory", rank: 12, sort: "size" },
  storage: { id: "storage", label: "Storage", rank: 13, sort: "size" },
  screen: { id: "screen", label: "Screen", rank: 14, sort: "size" },
};

const GENERATION_RANK = (v: string) => (v.startsWith("Series") ? 100 + Number(v.replace(/\D/g, "")) : Number(v.replace(/\D/g, "")) || 999);

export function compareValues(sort: FacetDef["sort"], a: string, b: string, order?: readonly string[]): number {
  if (sort === "fixed" && order) {
    const rank = (v: string) => (order.indexOf(v) + 1 || order.length + 1);
    return rank(a) - rank(b) || a.localeCompare(b);
  }
  if (sort === "size") return sizeRank(a) - sizeRank(b) || a.localeCompare(b);
  if (sort === "generation") return GENERATION_RANK(a) - GENERATION_RANK(b) || a.localeCompare(b);
  return a.localeCompare(b, "en", { numeric: true });
}

/**
 * The filter values one product offers, keyed by filter id. Known specs are
 * normalised; any other attribute keeps its own text, trimmed.
 */
export function productFacetValues(attributes: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, raw] of Object.entries(attributes)) {
    const value = raw?.trim().replace(/\s+/g, " ");
    if (!value) continue;
    const id = key
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    if (id === "processor") {
      const fam = processorFamily(value);
      if (fam) out.processor = fam;
      const gen = /intel|core|\bi[3579]\b|celeron|pentium/i.test(value) ? processorGeneration(value) : undefined;
      if (gen) out.generation = gen;
      continue;
    }
    if (id === "memory") {
      const v = memorySize(value);
      if (v) out.memory = v;
      continue;
    }
    if (id === "storage") {
      const v = storageSize(value);
      if (v) out.storage = v;
      continue;
    }
    if (id === "screen") {
      const v = screenSize(value);
      if (v) out.screen = v;
      continue;
    }
    out[id] = value;
  }
  return out;
}

export function facetLabel(id: string, key: string): string {
  return FACET_DEFS[id]?.label ?? key.charAt(0).toUpperCase() + key.slice(1);
}

/**
 * Processor, memory, storage and screen read from a product's name and key specs, for listings whose spec
 * sheet is empty: "HP EliteBook 830 G8 — Core i5, 16 GB, 512 GB", "HP EliteBook 830 G8 i5 11th Gen 8GB RAM
 * 256GB SSD" or "… 16/512". A size next to SSD, HDD or NVMe, or of 120 GB and more, is storage; a smaller one memory.
 */
export function specsFromName(p: { name: string; keySpecs: string[] }): Partial<Record<"processor" | "memory" | "storage" | "screen", string>> {
  const out: Partial<Record<"processor" | "memory" | "storage" | "screen", string>> = {};
  const text = [p.name, ...p.keySpecs].join(" · ");
  const fam = processorFamily(text);
  if (fam) {
    const gen = processorGeneration(text);
    out.processor = gen ? `${fam}, ${gen}` : fam;
  }
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(gb|tb)\b([^,·|/—–\d]{0,14})/gi)) {
    const n = Number(m[1]);
    const unit = m[2]!.toLowerCase();
    const after = (m[3] ?? "").toLowerCase();
    const isStorage = unit === "tb" || /ssd|hdd|nvme|emmc|m\.2|storage|disk/.test(after) || n >= 120;
    if (isStorage) out.storage ??= storageSize(`${m[1]} ${m[2]}${after}`);
    else if (/ram|ddr|memory/.test(after) || n <= 64) out.memory ??= memorySize(`${m[1]} GB`);
  }
  // "16/512" or "8GB/256GB" shorthand.
  if (!out.memory || !out.storage) {
    const pair = text.match(/\b(4|8|12|16|24|32|64)\s*(?:gb)?\s*\/\s*(128|256|512|1000|1024|2048|1|2)\s*(gb|tb)?\b/i);
    if (pair) {
      out.memory ??= `${pair[1]} GB`;
      const big = Number(pair[2]);
      out.storage ??= storageSize(`${pair[2]} ${pair[3] ?? (big <= 2 ? "TB" : "GB")}`);
    }
  }
  out.screen = screenSize(text);
  return out;
}
