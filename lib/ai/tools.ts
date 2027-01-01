import { termText } from "@/lib/term";
import "server-only";

import { activeCampaign, availability, conditionLabel, currentPrice, oneCardPerModel, productHref, sortProducts, totalStock } from "@/lib/catalog";
import { haystack } from "@/lib/search";
import { getProducts } from "@/lib/erp/client";
import { findModel, fitsFor, isPartType, listModels, PART_TYPES } from "@/lib/erp/parts";
import type { Product } from "@/lib/erp/types";

/**
 * The assistant's only tools (A1.7): catalogue search, price and stock, and the
 * parts compatibility rules. All read-only. Nothing here can change a price,
 * apply a discount, hold stock or place an order; prices come from the
 * catalogue exactly as every other page shows them, campaign prices included.
 */

export const DEPARTMENTS = ["laptops", "desktops-monitors", "printers-scanners", "cctv-security", "networking", "software", "parts-accessories"] as const;

export const TOOL_DEFS = [
  {
    name: "search_catalogue",
    description:
      "Search Deed's live catalogue. Returns real products with their current price in KES (excluding VAT), condition, key specs and availability. " +
      "Use short keywords (e.g. 'core i7 16gb', 'thinkpad', 'laser printer'), not whole sentences. Leave query empty to browse by price and department. " +
      "Results are the only products you may recommend.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Keywords; may be empty." },
        max_price: { type: ["integer", "null"], description: "Highest price in KES, or null." },
        min_price: { type: ["integer", "null"], description: "Lowest price in KES, or null." },
        department: { type: ["string", "null"], enum: [...DEPARTMENTS, null], description: "Limit to one department, or null." },
        condition: { type: "string", enum: ["any", "new", "renewed"] },
        in_stock_only: { type: "boolean", description: "Only items that can be collected or ordered now." },
      },
      required: ["query", "max_price", "min_price", "department", "condition", "in_stock_only"],
      additionalProperties: false,
    },
  },
  {
    name: "get_product_details",
    description:
      "Full details for up to 4 products by id: all specifications, warranty, availability per shop, any campaign price and when it ends, and for renewed units the test results (grade, battery health). Use before comparing products or answering a specific question about one.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { product_ids: { type: "array", items: { type: "string" }, description: "Product ids from search results (1–4)." } },
      required: ["product_ids"],
      additionalProperties: false,
    },
  },
  {
    name: "check_part_fit",
    description:
      "Deed's parts compatibility rules: which batteries, memory, storage, chargers, screens and keyboards fit a given machine model, and why a part does or doesn't fit (free slots, maximum memory, speed). Use whenever the customer asks about upgrading or replacing a part.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        machine: { type: "string", description: "The customer's machine, e.g. 'ThinkPad T480' or 'EliteBook 840 G8'." },
        part_type: { type: ["string", "null"], enum: [...PART_TYPES, null] },
      },
      required: ["machine", "part_type"],
      additionalProperties: false,
    },
  },
] as const;

export type ToolName = (typeof TOOL_DEFS)[number]["name"];

function summary(p: Product, now: number) {
  const camp = activeCampaign(p, now);
  return {
    id: p.id,
    name: p.name,
    brand: p.brand,
    category: p.categoryName,
    condition: conditionLabel(p),
    price_kes: currentPrice(p, now),
    ...(camp ? { usual_price_kes: camp.referencePrice, campaign: camp.campaignName } : {}),
    key_specs: [...p.keySpecs, ...Object.entries(p.attributes).filter(([k]) => k !== "condition").map(([, v]) => v)].slice(0, 6),
    ...(p.unit ? { grade: p.unit.passport.grade, battery_health_pct: p.unit.passport.batteryHealthPct } : {}),
    ...(p.choices ? { comes_in: `${p.choices.count} ${p.choices.by === "length" ? "lengths" : "colours"}: the customer picks on its page`, colours: p.choices.colours } : {}),
    ...((p.unitsOfModel ?? 1) > 1 ? { tested_units_of_this_model: p.unitsOfModel } : {}),
    availability: availability(p).short,
    orderable: availability(p).orderable,
    url: productHref(p),
  };
}

function details(p: Product, now: number) {
  const camp = activeCampaign(p, now);
  return {
    ...summary(p, now),
    description: p.description.slice(0, 600),
    specs: p.specs.map((s) => `${s.label}: ${s.value}`),
    warranty: `${termText(p.warranty.months)} (${p.warranty.provider === "manufacturer" ? (p.warranty.providerName ?? "manufacturer") : p.warranty.provider})`,
    availability_detail: availability(p).label,
    ...(camp ? { campaign_ends: camp.endsAt } : {}),
    ...(p.unit
      ? {
          test_results: {
            grade: p.unit.passport.grade,
            battery_health_pct: p.unit.passport.batteryHealthPct,
            battery_runtime_minutes: p.unit.passport.batteryRuntimeMinutes,
            storage_health_pct: p.unit.passport.storageHealthPct,
            cosmetic_notes: p.unit.passport.cosmeticNotes,
          },
          upgrades_available: p.unit.upgrades.map((g) => `${g.label}: ${g.options.map((o) => `${o.label}${o.included ? " (fitted)" : ` (+KES ${o.priceDelta})`}`).join(", ")}`),
        }
      : {}),
    rating: p.rating ? `${p.rating.average.toFixed(1)} from ${p.rating.count} verified buyers` : undefined,
  };
}

const words = (q: string) =>
  q
    .toLowerCase()
    .replace(/(\d+)\s+(gb|tb)/g, "$1$2")
    .split(/[^a-z0-9.]+/)
    .map((t) => t.replace(/\.$/, ""))
    .filter((t) => t.length > 1);

export async function searchCatalogue(input: { query: string; max_price: number | null; min_price: number | null; department: string | null; condition: string; in_stock_only: boolean }, now = Date.now()) {
  const all = await getProducts();
  const terms = words(input.query ?? "");
  const scored = all
    .filter((p) => !input.department || p.departmentSlug === input.department)
    .filter((p) => input.condition !== "new" || p.mode === "new_stocked" || p.mode === "new_vendor")
    .filter((p) => input.condition !== "renewed" || p.mode === "deed_renewed" || p.mode === "vendor_refurbished")
    .filter((p) => input.max_price == null || currentPrice(p, now) <= input.max_price)
    .filter((p) => input.min_price == null || currentPrice(p, now) >= input.min_price)
    .filter((p) => !input.in_stock_only || availability(p).orderable)
    .map((p) => {
      const hay = haystack(p);
      return { p, score: terms.filter((t) => hay.includes(t)).length };
    })
    .filter((x) => !terms.length || x.score > 0);
  const best = sortProducts(
    scored.map((x) => x.p),
    "best",
    now,
  );
  const rank = new Map(best.map((p, i) => [p.id, i]));
  scored.sort((a, b) => b.score - a.score || rank.get(a.p.id)! - rank.get(b.p.id)!);
  // One result per renewed model (its best-value unit), so the answer isn't three copies of one machine.
  const cards = oneCardPerModel(scored.map((x) => x.p), now);
  const results = cards.slice(0, 8).map((p) => summary(p, now));
  return { count: cards.length, results, ...(results.length ? {} : { note: "Nothing in the catalogue matches. Say so honestly; suggest widening the budget or a different kind of product." }) };
}

export async function productDetails(ids: string[], now = Date.now()) {
  const all = await getProducts();
  const want = [...new Set(ids)].slice(0, 4);
  const found = want.map((id) => all.find((p) => p.id === id)).filter((p): p is Product => Boolean(p));
  return { products: found.map((p) => details(p, now)), ...(found.length < want.length ? { not_found: want.filter((id) => !found.some((p) => p.id === id)) } : {}) };
}

export async function partFit(machine: string, partType: string | null, now = Date.now()) {
  const models = await listModels();
  const model = findModel(models, machine);
  if (!model) return { found: false, known_models: models.map((m) => m.name), note: "Deed's rules don't know this machine. Suggest the parts finder page (/parts) or asking a person." };
  const r = await fitsFor(model.slug);
  if (!r) return { found: false, note: "The compatibility rules are unavailable right now." };
  const all = await getProducts();
  const parts = r.parts
    .filter((x) => !partType || !isPartType(partType) || x.type === partType)
    .map((x) => {
      const p = all.find((q) => q.id === x.productId);
      return p ? { id: p.id, name: p.name, type: x.type, fit: x.fit.status, reason: x.fit.reason, reason_value: x.fit.value, price_kes: currentPrice(p, now), in_stock: totalStock(p) > 0, url: productHref(p) } : null;
    })
    .filter(Boolean);
  return { found: true, machine: r.model.name, parts, parts_finder: `/parts?model=${r.model.slug}${partType ? `&type=${partType}` : ""}` };
}

/** Runs one tool call. Inputs are re-checked here: the model's arguments are never trusted blindly. */
export async function runTool(name: string, raw: unknown): Promise<unknown> {
  const x = (raw ?? {}) as Record<string, unknown>;
  const int = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : null);
  switch (name) {
    case "search_catalogue":
      return searchCatalogue({
        query: typeof x.query === "string" ? x.query.slice(0, 120) : "",
        max_price: int(x.max_price),
        min_price: int(x.min_price),
        department: (DEPARTMENTS as readonly string[]).includes(x.department as string) ? (x.department as string) : null,
        condition: x.condition === "new" || x.condition === "renewed" ? x.condition : "any",
        in_stock_only: x.in_stock_only === true,
      });
    case "get_product_details":
      return productDetails(Array.isArray(x.product_ids) ? x.product_ids.filter((i): i is string => typeof i === "string").slice(0, 4) : []);
    case "check_part_fit":
      return partFit(typeof x.machine === "string" ? x.machine.slice(0, 80) : "", typeof x.part_type === "string" ? x.part_type : null);
    default:
      throw new Error(`Unknown tool ${name}`);
  }
}
