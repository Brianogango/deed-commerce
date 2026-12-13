import "server-only";

import type { Prisma } from "@prisma/client";

import { db } from "./db";

/**
 * Message preferences by topic and channel (A3.11). Order, payment and
 * collection messages can't be switched off; offers need the customer's
 * consent (§20, Data Protection Act), which is recorded with its date.
 */

export const CHANNELS = ["sms", "whatsapp", "email"] as const;
export type Channel = (typeof CHANNELS)[number];

export const TOPICS = [
  { id: "orders", label: "Orders and payments", locked: true, defaults: ["sms", "whatsapp", "email"] },
  { id: "collection", label: "Collection codes", locked: true, defaults: ["sms"], only: ["sms"] },
  { id: "repairs", label: "Repairs and warranty", defaults: ["sms", "whatsapp", "email"] },
  { id: "support", label: "Replies to your support requests", defaults: ["sms", "whatsapp", "email"] },
  { id: "savings", label: "Savings reminders", defaults: ["sms", "whatsapp"] },
  { id: "price_alerts", label: "Price alerts you set", defaults: ["sms"] },
  { id: "reviews", label: "Review requests", defaults: ["sms", "email"] },
  { id: "offers", label: "Offers", defaults: [], consent: true },
] as const satisfies readonly { id: string; label: string; locked?: boolean; defaults: readonly Channel[]; only?: readonly Channel[]; consent?: boolean }[];

/** Topic names in Kiswahili. */
export const TOPIC_LABEL_SW: Record<Topic, string> = {
  orders: "Oda na malipo",
  collection: "Namba za kuchukua",
  repairs: "Matengenezo na dhamana",
  support: "Majibu ya maombi yako ya msaada",
  savings: "Vikumbusho vya akiba",
  price_alerts: "Arifa za bei ulizoweka",
  reviews: "Maombi ya maoni",
  offers: "Ofa",
};

export type Topic = (typeof TOPICS)[number]["id"];
export type Prefs = Record<Topic, Channel[]>;

export function resolvePrefs(stored: unknown, marketingConsent: boolean): Prefs {
  const raw = (stored && typeof stored === "object" ? stored : {}) as Record<string, unknown>;
  const out = {} as Prefs;
  for (const t of TOPICS) {
    const allowed: readonly Channel[] = "only" in t ? t.only : CHANNELS;
    const saved = Array.isArray(raw[t.id]) ? (raw[t.id] as unknown[]).filter((c): c is Channel => (allowed as readonly string[]).includes(c as string)) : null;
    let chosen: Channel[] = "locked" in t && t.locked ? [...t.defaults] : (saved ?? [...t.defaults]);
    if ("consent" in t && t.consent && !marketingConsent) chosen = [];
    out[t.id] = chosen;
  }
  return out;
}

export async function prefsFor(customerId: string): Promise<Prefs> {
  const c = await db.customer.findUniqueOrThrow({ where: { id: customerId }, select: { messagePrefs: true, marketingConsent: true } });
  return resolvePrefs(c.messagePrefs, c.marketingConsent);
}

export async function wants(customerId: string, topic: Topic, channel: Channel = "sms"): Promise<boolean> {
  return (await prefsFor(customerId))[topic].includes(channel);
}

/** Saves the switchable topics. Choosing any channel for offers records consent; clearing them withdraws it. */
export async function savePrefs(customerId: string, chosen: Partial<Record<Topic, Channel[]>>) {
  const store: Record<string, Channel[]> = {};
  for (const t of TOPICS) {
    if ("locked" in t && t.locked) continue;
    const allowed: readonly Channel[] = "only" in t ? t.only : CHANNELS;
    store[t.id] = (chosen[t.id] ?? []).filter((c) => allowed.includes(c));
  }
  const consent = store.offers!.length > 0;
  const current = await db.customer.findUniqueOrThrow({ where: { id: customerId }, select: { marketingConsent: true } });
  await db.customer.update({
    where: { id: customerId },
    data: {
      messagePrefs: store as unknown as Prisma.InputJsonValue,
      marketingConsent: consent,
      marketingConsentAt: consent !== current.marketingConsent ? new Date() : undefined,
    },
  });
}
