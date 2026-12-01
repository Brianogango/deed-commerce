import "server-only";

import { erpCall, plainText } from "./call";
import { isMockMode } from "./client";

/**
 * Parts finder (A1.13). Compatibility comes from the ERP's parts rules: free
 * slots, maximum memory and speed limits per machine, and which batteries,
 * chargers, screens and keyboards fit. The ERP returns a structured verdict
 * per part; the store words it in the shopper's language and never hides a
 * part that doesn't fit (it says so instead).
 *
 * ERP endpoints (to agree):
 *   GET /parts/models               machines the rules know: [{ slug, name, brand }]
 *   GET /parts/fits?model={slug}    { model, parts: [{ productId, type, fit }] }
 *   GET /parts/lookup?pn={number}   { productId, fits: [{ slug, name, status }] } or 404
 */

export const PART_TYPES = ["battery", "memory", "storage", "charger", "screen", "keyboard"] as const;
export type PartType = (typeof PART_TYPES)[number];
export const isPartType = (t: unknown): t is PartType => typeof t === "string" && (PART_TYPES as readonly string[]).includes(t);

export type FitStatus = "compatible" | "works" | "incompatible";
/**
 * Why, in data: free_slots (value: n), max_total (GB), runs_at (MT/s), fitted_free,
 * needs (value: what the machine takes, e.g. "DDR4"), too_big (max GB), low_power (W needed).
 */
export type FitReason = "free_slots" | "max_total" | "runs_at" | "fitted_free" | "needs" | "too_big" | "low_power";
export interface Fit {
  status: FitStatus;
  reason?: FitReason;
  value?: string | number;
}

export interface MachineModel {
  slug: string;
  name: string;
  brand: string;
}

export interface PartFit {
  productId: string;
  type: PartType;
  fit: Fit;
}

const STATUSES: FitStatus[] = ["compatible", "works", "incompatible"];
const REASONS: FitReason[] = ["free_slots", "max_total", "runs_at", "fitted_free", "needs", "too_big", "low_power"];

function parseFit(f: unknown): Fit | null {
  const x = (f ?? {}) as Record<string, unknown>;
  if (!STATUSES.includes(x.status as FitStatus)) return null;
  return {
    status: x.status as FitStatus,
    reason: REASONS.includes(x.reason as FitReason) ? (x.reason as FitReason) : undefined,
    value: typeof x.value === "number" ? x.value : plainText(x.value, 40),
  };
}

function parseModel(m: unknown): MachineModel | null {
  const x = (m ?? {}) as Record<string, unknown>;
  const slug = plainText(x.slug, 80);
  const name = plainText(x.name, 120);
  return slug && name && /^[a-z0-9-]+$/.test(slug) ? { slug, name, brand: plainText(x.brand, 40) ?? "" } : null;
}

export async function listModels(): Promise<MachineModel[]> {
  if (!isMockMode()) {
    const r = await erpCall<unknown[] | null>("GET", "/parts/models");
    return (Array.isArray(r) ? r : []).map(parseModel).filter((m): m is MachineModel => Boolean(m));
  }
  return MACHINES.map(({ slug, name, brand }) => ({ slug, name, brand }));
}

/** A model from a slug, or from what the shopper typed (its name, or part of it). */
export function findModel(models: MachineModel[], q: string): MachineModel | undefined {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const n = norm(q);
  if (!n) return undefined;
  return models.find((m) => m.slug === q) ?? models.find((m) => norm(m.name) === n) ?? models.find((m) => norm(m.name).includes(n) || n.includes(norm(m.name).replace(/^(lenovo|hp|dell) /, "")));
}

export async function fitsFor(slug: string): Promise<{ model: MachineModel; parts: PartFit[] } | null> {
  if (!isMockMode()) {
    const r = await erpCall<{ model?: unknown; parts?: unknown } | null>("GET", `/parts/fits?model=${encodeURIComponent(slug)}`);
    const model = parseModel(r?.model);
    if (!model) return null;
    const parts = (Array.isArray(r?.parts) ? r.parts : [])
      .map((p) => {
        const x = p as Record<string, unknown>;
        const fit = parseFit(x.fit);
        const productId = plainText(x.productId, 80);
        return productId && fit && isPartType(x.type) ? { productId, type: x.type, fit } : null;
      })
      .filter((p): p is PartFit => Boolean(p));
    return { model, parts };
  }
  const m = MACHINES.find((x) => x.slug === slug);
  if (!m) return null;
  return { model: { slug: m.slug, name: m.name, brand: m.brand }, parts: PARTS.map((p) => ({ productId: p.productId, type: p.type, fit: mockFit(m, p) })) };
}

/** A part by its part number or FRU, and the machines it fits. */
export async function lookupPart(pn: string): Promise<{ productId: string; fits: (MachineModel & { status: FitStatus })[] } | null> {
  const q = pn.trim().toUpperCase().replace(/\s+/g, "");
  if (q.length < 3) return null;
  if (!isMockMode()) {
    const r = await erpCall<{ productId?: unknown; fits?: unknown } | null>("GET", `/parts/lookup?pn=${encodeURIComponent(q)}`);
    const productId = plainText(r?.productId, 80);
    if (!productId) return null;
    const fits = (Array.isArray(r?.fits) ? r.fits : [])
      .map((f) => {
        const m = parseModel(f);
        const st = (f as Record<string, unknown>)?.status;
        return m && STATUSES.includes(st as FitStatus) ? { ...m, status: st as FitStatus } : null;
      })
      .filter((f): f is MachineModel & { status: FitStatus } => Boolean(f));
    return { productId, fits };
  }
  const part = PARTS.find((p) => p.partNumbers.some((n) => n.toUpperCase().replace(/\s+/g, "") === q));
  if (!part) return null;
  const fits = MACHINES.map((m) => ({ slug: m.slug, name: m.name, brand: m.brand, status: mockFit(m, part).status })).filter((f) => f.status !== "incompatible");
  return { productId: part.productId, fits };
}

// ---------------------------------------------------------------- mock parts rules (test sites)

interface Machine extends MachineModel {
  memory: { type: "DDR3L" | "DDR4" | "DDR5"; speed: number; slots: number; onboard: number; max: number };
  storage: ("m2-nvme" | "sata-2.5")[];
  charger: { plug: "usb-c" | "hp-barrel"; watts: number };
  batteries: string[];
  screen: string;
  keyboards: string[];
}

type MockPart = { productId: string; type: PartType; partNumbers: string[] } & (
  | { type: "memory"; memType: "DDR3L" | "DDR4" | "DDR5"; speed: number; gb: number }
  | { type: "storage"; form: "m2-nvme" | "sata-2.5" }
  | { type: "charger"; plug: "usb-c" | "hp-barrel"; watts: number }
  | { type: "battery" }
  | { type: "screen"; screen: string }
  | { type: "keyboard" }
);

const MACHINES: Machine[] = [
  { slug: "thinkpad-t14-gen1", name: "Lenovo ThinkPad T14 Gen 1", brand: "Lenovo", memory: { type: "DDR4", speed: 3200, slots: 1, onboard: 16, max: 48 }, storage: ["m2-nvme"], charger: { plug: "usb-c", watts: 65 }, batteries: ["5B10W13930"], screen: "14-fhd-30", keyboards: [] },
  { slug: "thinkpad-t480", name: "Lenovo ThinkPad T480", brand: "Lenovo", memory: { type: "DDR4", speed: 2400, slots: 2, onboard: 0, max: 64 }, storage: ["m2-nvme"], charger: { plug: "usb-c", watts: 65 }, batteries: ["01AV489"], screen: "14-fhd-30", keyboards: ["01HX419"] },
  { slug: "elitebook-840-g8", name: "HP EliteBook 840 G8", brand: "HP", memory: { type: "DDR4", speed: 3200, slots: 2, onboard: 0, max: 64 }, storage: ["m2-nvme"], charger: { plug: "usb-c", watts: 65 }, batteries: [], screen: "14-fhd-30", keyboards: [] },
  { slug: "elitebook-830-g8", name: "HP EliteBook 830 G8", brand: "HP", memory: { type: "DDR4", speed: 3200, slots: 2, onboard: 0, max: 64 }, storage: ["m2-nvme"], charger: { plug: "usb-c", watts: 65 }, batteries: [], screen: "13-fhd-30", keyboards: [] },
  { slug: "latitude-5420", name: "Dell Latitude 5420", brand: "Dell", memory: { type: "DDR4", speed: 3200, slots: 2, onboard: 0, max: 64 }, storage: ["m2-nvme"], charger: { plug: "usb-c", watts: 65 }, batteries: [], screen: "14-fhd-30", keyboards: [] },
  { slug: "probook-450-g3", name: "HP ProBook 450 G3", brand: "HP", memory: { type: "DDR3L", speed: 1600, slots: 2, onboard: 0, max: 16 }, storage: ["sata-2.5"], charger: { plug: "hp-barrel", watts: 65 }, batteries: [], screen: "15-hd-30", keyboards: [] },
];

const PARTS: MockPart[] = [
  { productId: "p-kingston-16gb", type: "memory", memType: "DDR4", speed: 3200, gb: 16, partNumbers: ["KVR32S22D8/16"] },
  { productId: "p-kingston-32gb", type: "memory", memType: "DDR4", speed: 3200, gb: 32, partNumbers: ["KVR32S22D8/32"] },
  { productId: "p-crucial-16gb-2666", type: "memory", memType: "DDR4", speed: 2666, gb: 16, partNumbers: ["CT16G4SFD8266"] },
  { productId: "p-crucial-16gb-ddr5", type: "memory", memType: "DDR5", speed: 4800, gb: 16, partNumbers: ["CT16G48C40S5"] },
  { productId: "p-samsung-980-1tb", type: "storage", form: "m2-nvme", partNumbers: ["MZ-V8V1T0BW"] },
  { productId: "p-samsung-870-1tb", type: "storage", form: "sata-2.5", partNumbers: ["MZ-77E1T0BW"] },
  { productId: "p-lenovo-65w-usbc", type: "charger", plug: "usb-c", watts: 65, partNumbers: ["4X20M26268"] },
  { productId: "p-lenovo-5b10w13930", type: "battery", partNumbers: ["5B10W13930"] },
  { productId: "p-lenovo-01av489", type: "battery", partNumbers: ["01AV489"] },
  { productId: "p-screen-14-fhd-30pin", type: "screen", screen: "14-fhd-30", partNumbers: ["NV140FHM-N49"] },
  { productId: "p-kb-thinkpad-t480", type: "keyboard", partNumbers: ["01HX419"] },
];

const FORM_NAME = { "m2-nvme": "M.2 NVMe", "sata-2.5": '2.5" SATA' } as const;

function mockFit(m: Machine, p: MockPart): Fit {
  switch (p.type) {
    case "memory": {
      if (p.memType !== m.memory.type) return { status: "incompatible", reason: "needs", value: m.memory.type };
      if (m.memory.onboard + p.gb > m.memory.max || p.gb > m.memory.max) return { status: "incompatible", reason: "too_big", value: m.memory.max };
      if (p.speed < m.memory.speed) return { status: "works", reason: "runs_at", value: p.speed };
      if (p.speed > m.memory.speed) return { status: "compatible", reason: "runs_at", value: m.memory.speed };
      // With memory soldered on, the slots are free for upgrades, unless this fills the machine to its maximum.
      // Otherwise the slots may already be filled, so the honest limit is the machine's maximum.
      if (m.memory.onboard > 0 && m.memory.onboard + p.gb < m.memory.max) return { status: "compatible", reason: "free_slots", value: m.memory.slots };
      return { status: "compatible", reason: "max_total", value: m.memory.max };
    }
    case "storage":
      return m.storage.includes(p.form) ? { status: "compatible" } : { status: "incompatible", reason: "needs", value: m.storage.map((f) => FORM_NAME[f]).join(" / ") };
    case "charger":
      if (p.plug !== m.charger.plug) return { status: "incompatible", reason: "needs", value: m.charger.plug === "usb-c" ? "USB-C" : "HP barrel plug" };
      return p.watts >= m.charger.watts ? { status: "compatible" } : { status: "works", reason: "low_power", value: m.charger.watts };
    case "battery":
      return m.batteries.some((b) => p.partNumbers.includes(b)) ? { status: "compatible", reason: "fitted_free" } : { status: "incompatible" };
    case "screen":
      return p.screen === m.screen ? { status: "compatible" } : { status: "incompatible" };
    case "keyboard":
      return m.keyboards.some((k) => p.partNumbers.includes(k)) ? { status: "compatible" } : { status: "incompatible" };
  }
}
