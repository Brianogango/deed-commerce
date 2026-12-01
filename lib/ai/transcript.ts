import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The conversation lives in the browser, signed by the store, so the server
 * keeps nothing and a visitor can't put words in the assistant's mouth by
 * editing earlier answers. Only the last few turns are kept, and a
 * conversation expires after a day.
 */

export interface Turn {
  /** What the customer wrote. */
  u: string;
  /** The assistant's answer, as the JSON it produced. */
  a: string;
}

export const MAX_TURNS = 8;
export const MAX_CONVERSATION = 24;
const TTL_S = 24 * 3600;

function secret(): string {
  return process.env.ERP_WEBHOOK_SECRET ?? (process.env.SITE_ENV === "production" ? "" : "development-only-assistant-secret");
}

const sign = (body: string) => createHmac("sha256", secret()).update(`ai:${body}`).digest("base64url");

export interface Conversation {
  turns: Turn[];
  /** Messages sent in this conversation, including turns no longer kept. */
  count: number;
}

export function sealConversation(c: Conversation, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ t: c.turns.slice(-MAX_TURNS), n: c.count, e: Math.floor(now / 1000) + TTL_S })).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function openConversation(state: unknown, now = Date.now()): Conversation | null {
  if (typeof state !== "string" || state.length > 64_000 || !secret()) return null;
  const [body, sig] = state.split(".");
  if (!body || !sig) return null;
  const want = Buffer.from(sign(body));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const x = JSON.parse(Buffer.from(body, "base64url").toString()) as { t?: unknown; n?: unknown; e?: unknown };
    if (typeof x.e !== "number" || x.e < Math.floor(now / 1000) || !Array.isArray(x.t)) return null;
    const turns = x.t.filter((t): t is Turn => typeof t?.u === "string" && typeof t?.a === "string");
    return { turns, count: typeof x.n === "number" ? x.n : turns.length };
  } catch {
    return null;
  }
}
