import "server-only";

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { absoluteUrl } from "../site";
import { erpCall, plainText } from "./call";
import { isMockMode } from "./client";
import { ErpCommerceError } from "./commerce";

/**
 * Repairs (A1.16, A3.9) live in the ERP: booking, diagnosis, the quote, the
 * customer's approval and payment all happen on the ERP's repair pages. The
 * store lists the customer's repairs and opens those pages through a signed
 * link, so the customer isn't asked for their phone number and reference again.
 * The store never stores a repair or its outcome.
 *
 * ERP endpoints (to agree):
 *   GET  /repairs/services                    common repairs with "from" prices and typical times
 *   GET  /repairs?customerPhone=              the customer's repairs
 *   POST /portal-links                        { kind, customerPhone?, ref?, serial?, returnUrl } → { url, expiresAt }
 * Event: repair.status_changed { repair_id, number, customer_phone, state }
 */

export type RepairState = "booked" | "diagnosing" | "quote_ready" | "approved" | "in_repair" | "ready" | "collected" | "declined" | "cancelled";
const STATES: RepairState[] = ["booked", "diagnosing", "quote_ready", "approved", "in_repair", "ready", "collected", "declined", "cancelled"];
export const isRepairState = (s: unknown): s is RepairState => typeof s === "string" && (STATES as string[]).includes(s);

export interface Repair {
  repairId: string;
  number: string;
  device: string;
  serialMasked?: string;
  reported?: string;
  state: RepairState;
  /** KES, incl. VAT, once diagnosed. */
  quote?: number;
  updatedAt: string;
}

export interface RepairService {
  name: string;
  /** "from" price in KES; with diagnosisOnly, the price is the diagnosis fee. */
  from: number;
  diagnosisOnly?: boolean;
  /** Typical time in working days; 0 = same day. */
  daysMin: number;
  daysMax: number;
}

export type PortalKind = "repair" | "repair_new" | "repair_track" | "warranty";

/** Repairs that need the customer: a quote to approve, or a device to collect. */
export const needsAttention = (r: Repair) => r.state === "quote_ready" || r.state === "ready";
export const isOpen = (r: Repair) => !["collected", "declined", "cancelled"].includes(r.state);

export async function getRepairServices(): Promise<RepairService[]> {
  if (!isMockMode()) {
    const r = await erpCall<unknown[] | null>("GET", "/repairs/services");
    return (Array.isArray(r) ? r : [])
      .map((x) => x as Record<string, unknown>)
      .filter((x) => plainText(x.name) && Number.isFinite(Number(x.from)))
      .slice(0, 12)
      .map((x) => ({ name: plainText(x.name, 80)!, from: Math.round(Number(x.from)), diagnosisOnly: x.diagnosisOnly === true, daysMin: Math.max(0, Number(x.daysMin) || 0), daysMax: Math.max(0, Number(x.daysMax) || Number(x.daysMin) || 0) }));
  }
  return [
    { name: "Screen replacement", from: 6_500, daysMin: 1, daysMax: 2 },
    { name: "Battery replacement", from: 4_500, daysMin: 0, daysMax: 0 },
    { name: "Keyboard", from: 3_800, daysMin: 1, daysMax: 1 },
    { name: "Charging port / no power", from: 1_000, diagnosisOnly: true, daysMin: 1, daysMax: 3 },
  ];
}

export function parseRepair(x: Record<string, unknown>): Repair | null {
  const repairId = plainText(x.repairId, 80);
  const number = plainText(x.number, 40);
  if (!repairId || !number || !isRepairState(x.state)) return null;
  const quote = Number(x.quote);
  return {
    repairId,
    number,
    device: plainText(x.device, 120) ?? "Device",
    // Only masked serials ever reach a page (§10).
    serialMasked: typeof x.serialMasked === "string" && x.serialMasked.includes("•") ? x.serialMasked.slice(0, 40) : undefined,
    reported: plainText(x.reported, 160),
    state: x.state,
    quote: Number.isFinite(quote) && quote > 0 ? Math.round(quote) : undefined,
    updatedAt: plainText(x.updatedAt, 40) ?? new Date().toISOString(),
  };
}

export async function listRepairs(customerPhone: string): Promise<Repair[]> {
  if (!isMockMode()) {
    const r = await erpCall<unknown[] | null>("GET", `/repairs?customerPhone=${encodeURIComponent(customerPhone)}`);
    return (Array.isArray(r) ? r : []).map((x) => parseRepair(x as Record<string, unknown>)).filter((x): x is Repair => Boolean(x));
  }
  return [...mock.repairs.values()].filter((r) => r.phone === customerPhone).map(({ phone: _p, ...r }) => r).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/**
 * A signed link into the ERP's repair pages for this customer (A3.9). Without
 * a customer, the ERP page asks for the phone number and reference itself.
 */
export async function portalLinkFor(input: { kind: PortalKind; customerPhone?: string; ref?: string; serial?: string; returnPath: string }): Promise<string> {
  const returnUrl = absoluteUrl(input.returnPath);
  if (!isMockMode()) {
    const r = await erpCall<{ url?: unknown } | null>("POST", "/portal-links", { kind: input.kind, customerPhone: input.customerPhone, ref: input.ref, serial: input.serial, returnUrl });
    const url = typeof r?.url === "string" ? r.url : "";
    const allowed = process.env.ERP_PORTAL_URL ? new URL(process.env.ERP_PORTAL_URL).host : new URL(process.env.ERP_BASE_URL!).host;
    // Only ever send the customer to the ERP's own host.
    if (!url.startsWith("https://") || new URL(url).host !== allowed) throw new ErpCommerceError("Unexpected reply from POST /portal-links");
    return url;
  }
  // Test sites: the sample ERP portal pages in this app, on the same host (a relative link).
  const path = input.kind === "repair" && input.ref ? `/erp-portal/repair/${encodeURIComponent(input.ref)}` : input.kind === "repair_track" ? "/erp-portal/repair/track" : "/erp-portal/repair/new";
  const q = new URLSearchParams({ back: input.returnPath });
  if (input.serial) q.set("serial", input.serial);
  if (input.customerPhone) q.set("t", mockPortalToken(input.customerPhone));
  return `${path}?${q}`;
}

// ---------------------------------------------------------------- mock (test sites)

interface MockRepair extends Repair {
  phone: string;
}
interface MockRepairs {
  n: number;
  repairs: Map<string, MockRepair>;
}
const g = globalThis as unknown as { __deedMockRepairs?: MockRepairs };
const mock: MockRepairs = (g.__deedMockRepairs ??= { n: 123, repairs: new Map() });

function secret(): string {
  return process.env.ERP_WEBHOOK_SECRET ?? (process.env.SITE_ENV === "production" ? "" : "development-only-portal-secret");
}
const TOKEN_TTL_S = 15 * 60;

/** The sample portal's stand-in for the ERP's signed link: phone + expiry, HMAC-signed. */
export function mockPortalToken(phone: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + TOKEN_TTL_S;
  const sig = createHmac("sha256", secret()).update(`portal:${phone}:${exp}`).digest("hex");
  return Buffer.from(`${phone}.${exp}.${sig}`).toString("base64url");
}

export function verifyMockPortalToken(token: string | undefined, now = Date.now()): string | null {
  if (!token || !secret()) return null;
  const [phone, exp, sig] = Buffer.from(token, "base64url").toString().split(".");
  if (!phone || !exp || !sig || !/^[0-9a-f]{64}$/.test(sig) || Number(exp) < Math.floor(now / 1000)) return null;
  const want = createHmac("sha256", secret()).update(`portal:${phone}:${exp}`).digest();
  const got = Buffer.from(sig, "hex");
  return want.length === got.length && timingSafeEqual(want, got) ? phone : null;
}

function assertTestSite() {
  if (!isMockMode() || process.env.SITE_ENV === "production") throw new Error("Mock ERP controls are only available on the sample catalogue.");
}

/** Sample ERP: book a repair (the ERP's booking page). */
export function mockBookRepair(phone: string, device: string, reported: string, serialMasked?: string): MockRepair {
  assertTestSite();
  mock.n += 1;
  const r: MockRepair = { repairId: `rep_${randomBytes(6).toString("hex")}`, number: `REP-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}${mock.n}`, device: device.slice(0, 120), reported: reported.slice(0, 160), serialMasked, state: "booked", updatedAt: new Date().toISOString(), phone };
  mock.repairs.set(r.number, r);
  return r;
}

export function mockRepair(number: string): MockRepair | undefined {
  assertTestSite();
  return mock.repairs.get(number);
}

/** Sample ERP: the workshop moves a repair on (diagnose → quote; approve; repair → ready → collected). */
export function mockAdvanceRepair(number: string, action: "diagnose" | "approve" | "next"): MockRepair | undefined {
  assertTestSite();
  const r = mock.repairs.get(number);
  if (!r) return undefined;
  if (action === "diagnose" && (r.state === "booked" || r.state === "diagnosing")) Object.assign(r, { state: "quote_ready", quote: 6_500 });
  else if (action === "approve" && r.state === "quote_ready") Object.assign(r, { state: "approved" });
  else if (action === "next") {
    const next: Partial<Record<RepairState, RepairState>> = { booked: "diagnosing", approved: "in_repair", in_repair: "ready", ready: "collected" };
    if (next[r.state]) r.state = next[r.state]!;
  }
  r.updatedAt = new Date().toISOString();
  return r;
}
