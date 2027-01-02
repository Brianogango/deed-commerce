import "server-only";

import { getStoreProfileBody } from "./erp/client";
import { parseShopRules, setShopRules } from "./shop-rules";
import { setStoreProfile, type SocialLink, type SocialNetwork, type StoreProfile } from "./site";

/**
 * The store's contact details from the ERP (E-commerce → Settings → Contact details and
 * Social links). Read once per request by the layouts, from the cached ERP response, and kept
 * for the whole server process so every page and the structured data use the same values.
 * A field the ERP leaves empty, or an ERP that can't be reached, falls back to the environment.
 */

const NETWORKS: Record<SocialNetwork, string> = {
  instagram: "Instagram",
  tiktok: "TikTok",
  telegram: "Telegram",
  facebook: "Facebook",
  x: "X",
  youtube: "YouTube",
  linkedin: "LinkedIn",
};

const text = (v: unknown, max: number): string | undefined => {
  const s = typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
  return s || undefined;
};
const digits = (v: unknown): string | undefined => {
  const d = typeof v === "string" ? v.replace(/\D/g, "") : "";
  return d.length >= 9 && d.length <= 15 ? d : undefined;
};

/** The ERP's /store-profile body as a profile, or null when it isn't one. */
export function parseStoreProfile(body: unknown): StoreProfile | null {
  if (!body || typeof body !== "object") return null;
  const o = body as Record<string, unknown>;
  const social: SocialLink[] = [];
  const raw = (o.social && typeof o.social === "object" ? o.social : {}) as Record<string, unknown>;
  for (const network of Object.keys(NETWORKS) as SocialNetwork[]) {
    const entry = raw[network] as { handle?: unknown; url?: unknown } | undefined;
    const url = typeof entry?.url === "string" && /^https:\/\/[^\s"<>]+$/i.test(entry.url) ? entry.url : null;
    if (!url) continue;
    social.push({ network, label: NETWORKS[network], handle: text(entry?.handle, 80)?.replace(/^@+/, "") ?? "", url });
  }
  const email = text(o.email, 120);
  const firm = (o.company && typeof o.company === "object" ? o.company : {}) as Record<string, unknown>;
  return {
    phoneDisplay: text(o.phoneDisplay, 24),
    phoneCall: digits(o.phoneCall),
    whatsapp: digits(o.whatsapp),
    whatsappGreeting: text(o.whatsappGreeting, 200),
    email: email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : undefined,
    supportHours: text(o.supportHours, 80),
    social,
    company: { legalName: text(firm.legalName, 120), address: text(firm.address, 200), registration: text(firm.registration, 60), odpcRegistration: text(firm.odpcRegistration, 60) },
    configured: Boolean((o.meta as { configured?: unknown } | undefined)?.configured),
  };
}

/** Refreshes the contact details from the ERP; on any failure the last good values stay. */
export async function loadStoreProfile(): Promise<void> {
  try {
    const body = await getStoreProfileBody();
    if (body === null) return;
    const profile = parseStoreProfile(body);
    if (profile) setStoreProfile(profile);
    const rules = parseShopRules(body);
    if (rules) setShopRules(rules);
  } catch (err) {
    console.warn(`[store-profile] keeping the last contact details: ${(err as Error).message}`);
  }
}
