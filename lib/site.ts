/**
 * Site-wide settings. The contact details (phone, WhatsApp, email, support hours, social links)
 * come from the ERP (E-commerce → Settings → Contact details / Social links), read by
 * lib/store-profile.ts; a detail the ERP leaves empty falls back to the environment (see .env.example).
 */

export type SocialNetwork = "instagram" | "tiktok" | "telegram" | "facebook" | "x" | "youtube" | "linkedin";
export interface SocialLink {
  network: SocialNetwork;
  label: string;
  /** The account name shown beside the network (empty when only a link was given). */
  handle: string;
  url: string;
}

/** What the ERP's store profile holds; any field may be missing. */
export interface StoreProfile {
  phoneDisplay?: string;
  phoneCall?: string;
  whatsapp?: string;
  whatsappGreeting?: string;
  email?: string;
  supportHours?: string;
  social: SocialLink[];
  /** The business named in the terms, privacy policy and order emails (ERP → Settings → Company details). */
  company?: { legalName?: string; address?: string; registration?: string; odpcRegistration?: string };
  /** True once the ERP's contact settings were saved: its social list then replaces the default one. */
  configured: boolean;
}

/** The social accounts the site links to until the ERP lists its own. */
const DEFAULT_SOCIAL: SocialLink[] = [
  { network: "instagram", label: "Instagram", handle: "deedtech", url: "https://www.instagram.com/deedtech" },
  { network: "tiktok", label: "TikTok", handle: "deedtech", url: "https://www.tiktok.com/@deedtech" },
];

// Shared by every request in this server process; lib/store-profile.ts refreshes it from the ERP.
const holder = globalThis as unknown as { __deedStoreProfile?: StoreProfile | null };
export function setStoreProfile(profile: StoreProfile | null): void {
  holder.__deedStoreProfile = profile;
}
function profile(): StoreProfile | null {
  return holder.__deedStoreProfile ?? null;
}

export const site = {
  name: "Deed Technologies",
  shortName: "Deed",
  tagline: "Tested renewed laptops, new office IT and IT services in Nairobi.",
  description:
    "Buy tested renewed laptops with their test records shown, new laptops, printers, CCTV, networking, software and parts, and outsourced IT services. Pay by M-Pesa and collect the same day in Nairobi, or get delivery.",
  url: (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/+$/, ""),
  get email(): string {
    return profile()?.email || (process.env.STORE_EMAIL ?? "hello@deed.africa");
  },
  get phoneDisplay(): string {
    return profile()?.phoneDisplay || (process.env.STORE_PHONE_DISPLAY ?? "0700 000 000");
  },
  /** The number a phone dials (tel:), in international form: the ERP's "number phones dial", else the shown number. */
  get phoneCall(): string {
    const raw = (profile()?.phoneCall || this.phoneDisplay).replace(/\D/g, "");
    return raw.startsWith("0") ? `254${raw.slice(1)}` : raw;
  },
  get whatsapp(): string {
    return (profile()?.whatsapp || (process.env.STORE_WHATSAPP ?? "254700000000")).replace(/\D/g, "");
  },
  /** The line written for the shopper when they open WhatsApp from the footer. */
  get whatsappGreeting(): string {
    return profile()?.whatsappGreeting || "";
  },
  /** When the phone and WhatsApp lines are answered, in words (empty when not set). */
  get supportHours(): string {
    return profile()?.supportHours || "";
  },
  /**
   * Production is indexed. A staging shop stays closed to search engines unless ALLOW_INDEXING=true:
   * set when the shop is public on its real domain before it moves to the live ERP. Needs a rebuild.
   */
  indexable: process.env.SITE_ENV === "production" || process.env.ALLOW_INDEXING === "true",
  /**
   * The business behind the shop, as the privacy policy and terms name it (Kenya Data Protection Act, 2019).
   * The ERP's Company details come first. LEGAL_NAME is the registered name; ODPC_REGISTRATION the certificate number once Deed is registered.
   */
  legal: {
    get name(): string {
      return profile()?.company?.legalName || process.env.LEGAL_NAME?.trim() || "Deed Technologies Ltd";
    },
    get address(): string {
      return profile()?.company?.address || process.env.LEGAL_ADDRESS?.trim() || "Nairobi, Kenya";
    },
    get registration(): string {
      return profile()?.company?.registration || process.env.COMPANY_REGISTRATION?.trim() || "";
    },
    get odpcRegistration(): string {
      return profile()?.company?.odpcRegistration || process.env.ODPC_REGISTRATION?.trim() || "";
    },
  },
  /** The social accounts linked from the footer and the structured data. */
  get social(): SocialLink[] {
    const p = profile();
    return p?.configured ? p.social : DEFAULT_SOCIAL;
  },
};

/** The placeholders the site runs with until the real details are set. */
const PLACEHOLDER_PHONE = /^(\+?254)?0?7?0{8}$/;

/**
 * The live site never goes out with a placeholder number or a localhost address: the footer's
 * "Call or WhatsApp" is the only phone line shoppers have, and the structured data search engines
 * read names the site's address. Called from the store's layout; on test sites it only warns.
 */
export function launchSettingsProblems(): string[] {
  const out: string[] = [];
  if (PLACEHOLDER_PHONE.test(site.phoneDisplay.replace(/\D/g, ""))) out.push("The store's phone number is not set (ERP → E-commerce → Settings → Contact details, or STORE_PHONE_DISPLAY)");
  if (PLACEHOLDER_PHONE.test(site.whatsapp)) out.push("The store's WhatsApp number is not set (ERP → E-commerce → Settings → Contact details, or STORE_WHATSAPP)");
  if (/^https?:\/\/(localhost|127\.|0\.0\.0\.0)/.test(site.url)) out.push("SITE_URL is still a localhost address");
  return out;
}

export function assertLaunchSettings(): void {
  const problems = launchSettingsProblems();
  if (!problems.length) return;
  if (process.env.SITE_ENV === "production") throw new Error(`The live site can't start: ${problems.join("; ")}.`);
}

export function absoluteUrl(path: string): string {
  return `${site.url}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Phase 1 buying channel: WhatsApp with the product and build already written. */
export function whatsappLink(message: string): string {
  return `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(message)}`;
}

/**
 * Navigation. Items from later phases stay hidden until their pages exist, so
 * nothing in the menu leads to a dead end (§14.4).
 */
export const NAV_LINKS = [
  { href: "/deals", label: "Deals", badge: "Sale", phase: 1 },
  { href: "/lipa-pole-pole", label: "Lipa Pole Pole", phase: 3 },
  { href: "/trade-in", label: "Trade-in", phase: 3 },
  { href: "/services", label: "IT services", phase: 1 },
  { href: "/business", label: "For business", phase: 1 },
  { href: "/help", label: "Help", phase: 1 },
] as const;

/** Which phase of §18 is live. 2 adds sign-in, cart, checkout and accounts; 3 adds partner items, Lipa Pole Pole and trade-in. */
export const CURRENT_PHASE = Number(process.env.STORE_PHASE ?? 3);

/**
 * Deed's ERP customer portal (repairs, warranty certificates; items marked ↗ in A3).
 * The portal should accept a signed link so the customer isn't asked to identify
 * again (A3.9); until that exists, these actions go to WhatsApp.
 */
export function portalLink(path: string): string | null {
  const base = process.env.ERP_PORTAL_URL?.replace(/\/+$/, "");
  return base ? `${base}${path}` : null;
}

/** A path on this site to return to (never "//host" or a full URL); otherwise the fallback. */
export function safeReturnPath(raw: unknown, fallback: string): string {
  return typeof raw === "string" && /^\/(?!\/)[^\s\\]*$/.test(raw) && raw.length <= 200 ? raw : fallback;
}
