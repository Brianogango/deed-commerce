import type { Product } from "@/lib/erp/types";
import { missingKeyboard } from "@/lib/listing-details";

import { modelName, titleParts } from "./catalog";

/**
 * Names for browser tabs, search results and the shopping feed. ERP names run on and often say the build twice
 * ("… Intel Core i5 - 16GB RAM 256GB SSD - 14" — 8th Gen Intel Core i5, 16GB RAM, 256GB SSD"); these say it once.
 */
const spec = (p: Product, label: string) => p.specs.find((s) => s.label === label)?.value ?? "";
const joined = (s: string) => s.replace(/(\d)\s+(GB|TB)\b/gi, "$1$2");

/** "Lenovo ThinkPad L490 Core i5 8th Gen 16GB RAM 256GB SSD": a renewed laptop's model and build, once each. */
export function renewedName(p: Product): string {
  const model = modelName(p.name).split(/\s+[-–—|]\s+|,/)[0]!.trim();
  const cpu = spec(p, "Processor").replace(/\b(?:Intel|AMD)\s+/gi, "").replace(/,\s*/g, " ").trim();
  const memory = joined(spec(p, "Memory"));
  const storage = joined(spec(p, "Storage"));
  const has = (s: string) => model.toLowerCase().includes(s.toLowerCase());
  const build = [cpu, memory && !/ram/i.test(memory) ? `${memory} RAM` : memory, storage].filter((s) => s && !has(s));
  return `${model} ${build.join(" ")}`.trim() + (missingKeyboard(p.name) ? " (no keyboard)" : "");
}

const LONGEST = 75;

/** Any other product: its name as it is, or when it runs on, its model and as many of its points as fit. */
export function shortName(name: string, longest = LONGEST): string {
  if (name.length <= longest) return name;
  const { model, build } = titleParts(name);
  let out = model;
  // The maker's number, when the name ends with it, is what people who know the item search for: it goes in first.
  const last = build.split(" · ").at(-1) ?? "";
  if (/^(?=.*[A-Z])(?=.*\d)[A-Z0-9-]{6,20}$/.test(last) && !model.includes(last) && `${out} ${last}`.length <= longest) out += ` ${last}`;
  for (const point of build.split(" · ").filter(Boolean)) {
    // Supplier lists run the colour into the sockets ("Black Color Connectivity: 1 VGA"): not for a title.
    if (/connectivity:/i.test(point)) break;
    if (out.includes(point)) continue;
    if (`${out}, ${point}`.length > longest) break;
    out += `, ${point}`;
  }
  return out;
}
