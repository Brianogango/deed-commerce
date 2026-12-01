"use server";

import { localize } from "@/lib/i18n/messages";

import { redirect } from "next/navigation";

import { openLinkIntoCart } from "@/lib/agent-app";
import { getSession } from "@/lib/auth/session";

/** The customer continues from an agent's link: items into their cart, then the normal checkout. */
async function continueFromLinkActionInner(token: string): Promise<{ error?: string }> {
  const session = await getSession();
  if (!session) redirect(`/sign-in?next=${encodeURIComponent(`/xpress/pay/${token}`)}`);
  const r = await openLinkIntoCart(token);
  if (!r.ok) return { error: r.error };
  redirect(`/checkout?point=${encodeURIComponent(r.pointId)}`);
}

export async function continueFromLinkAction(...args: Parameters<typeof continueFromLinkActionInner>) {
  return localize(await continueFromLinkActionInner(...args));
}
