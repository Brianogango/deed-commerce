/**
 * The terms Deed sets in the ERP (E-commerce → Settings → Shop rules, Holidays and cut-off): days to return and
 * exchange, the refund Finance approves, the smallest Lipa Pole Pole payment and the days the shops are closed.
 * They arrive with the contact details (lib/store-profile.ts). Until then, and for anything the ERP doesn't
 * send, the values below apply. Works in the browser too: components/LangProvider.tsx passes them on.
 */
export interface PastTerms {
  /** Orders placed before this keep these days. */
  until: string;
  renewedReturnDays: number;
  newReturnDays: number;
  exchangeDays: number;
}
export interface ShopRules {
  renewedReturnDays: number;
  newReturnDays: number;
  exchangeDays: number;
  /** Refunds above this wait for Finance (KES). */
  financeOver: number;
  /** Smallest Lipa Pole Pole payment (KES). */
  minTopUp: number;
  /** Minutes before closing; null: the server's own setting. */
  collectCutoffMins: number | null;
  /** YYYY-MM-DD the collection points are closed; null: the server's own list. */
  closedDays: string[] | null;
  past: PastTerms[];
}

export const DEFAULT_RULES: ShopRules = { renewedReturnDays: 30, newReturnDays: 7, exchangeDays: 14, financeOver: 10_000, minTopUp: 500, collectCutoffMins: null, closedDays: null, past: [] };

const holder = globalThis as unknown as { __deedShopRules?: ShopRules };
export const shopRules = (): ShopRules => holder.__deedShopRules ?? DEFAULT_RULES;
export function setShopRules(next: ShopRules): void {
  // The same rules keep their identity, so text already filled in is reused (withRules).
  if (JSON.stringify(next) !== JSON.stringify(shopRules())) holder.__deedShopRules = next;
}

const whole = (v: unknown, lo: number, hi: number): number | undefined => (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : undefined);

/** The ERP's `rules` object, or null when it sends none. */
export function parseShopRules(body: unknown): ShopRules | null {
  const raw = (body as { rules?: unknown } | null)?.rules;
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const d = DEFAULT_RULES;
  return {
    renewedReturnDays: whole(o.renewedReturnDays, 1, 365) ?? d.renewedReturnDays,
    newReturnDays: whole(o.newReturnDays, 1, 365) ?? d.newReturnDays,
    exchangeDays: whole(o.exchangeDays, 1, 365) ?? d.exchangeDays,
    financeOver: whole(o.financeOver, 0, 100_000_000) ?? d.financeOver,
    minTopUp: whole(o.minTopUp, 1, 1_000_000) ?? d.minTopUp,
    collectCutoffMins: whole(o.collectCutoffMins, 0, 1_440) ?? null,
    closedDays: Array.isArray(o.closedDays) ? o.closedDays.filter((x): x is string => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x)) : null,
    past: (Array.isArray(o.past) ? o.past : []).flatMap((p: Record<string, unknown> | null) => {
      const r = whole(p?.renewedReturnDays, 1, 365), n = whole(p?.newReturnDays, 1, 365), e = whole(p?.exchangeDays, 1, 365);
      return typeof p?.until === "string" && Number.isFinite(Date.parse(p.until)) && r && n && e ? [{ until: p.until, renewedReturnDays: r, newReturnDays: n, exchangeDays: e }] : [];
    }),
  };
}

/** Days under today's rules, or the longer ones in force when the order was placed. */
export function daysFor(key: "renewedReturnDays" | "newReturnDays" | "exchangeDays", placedAt?: Date | null): number {
  const r = shopRules();
  const then = placedAt ? r.past.filter((p) => placedAt.getTime() < Date.parse(p.until)).map((p) => p[key]) : [];
  return Math.max(r[key], ...then);
}

const num = (n: number) => n.toLocaleString("en-KE");
const TOKENS: Record<string, (r: ShopRules) => string> = {
  renewedDays: (r) => num(r.renewedReturnDays),
  newDays: (r) => num(r.newReturnDays),
  exchangeDays: (r) => num(r.exchangeDays),
  financeOver: (r) => num(r.financeOver),
  minTopUp: (r) => num(r.minTopUp),
};
const TOKEN = new RegExp(`\\{(${Object.keys(TOKENS).join("|")})\\}`, "g");

/** "Return it within {renewedDays} days" with today's rules. Other {placeholders} are left alone. */
export const fillRules = (s: string): string => (s.includes("{") ? s.replace(TOKEN, (_, k: string) => TOKENS[k]!(shopRules())) : s);

const filled = new WeakMap<object, { rules: ShopRules; value: unknown }>();

/** Every string in a text table (and every string its functions return) with today's rules filled in. */
export function withRules<T>(v: T): T {
  if (typeof v === "string") return fillRules(v) as T;
  if (typeof v === "function") {
    return ((...a: unknown[]) => {
      const out = (v as unknown as (...x: unknown[]) => unknown)(...a);
      return typeof out === "string" ? fillRules(out) : out;
    }) as T;
  }
  if (!v || typeof v !== "object" || !(Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype) || "$$typeof" in v) return v;
  const rules = shopRules();
  const hit = filled.get(v);
  if (hit?.rules === rules) return hit.value as T;
  const value = Array.isArray(v) ? v.map((x) => withRules(x)) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, withRules(x)]));
  filled.set(v, { rules, value });
  return value as T;
}
