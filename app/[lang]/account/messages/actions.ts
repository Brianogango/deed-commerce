"use server";

import { localize } from "@/lib/i18n/messages";

import { revalidateStore } from "@/lib/revalidate";

import { requireSession } from "@/lib/auth/session";
import { type Channel, CHANNELS, savePrefs, type Topic, TOPICS } from "@/lib/messages";

async function savePrefsActionInner(_prev: { ok?: string }, form: FormData): Promise<{ ok?: string }> {
  const session = await requireSession("/account/messages");
  const chosen: Partial<Record<Topic, Channel[]>> = {};
  for (const t of TOPICS) chosen[t.id] = CHANNELS.filter((c) => form.get(`${t.id}:${c}`) === "on");
  await savePrefs(session.customerId, chosen);
  revalidateStore("/account/messages");
  return { ok: "Saved." };
}

export async function savePrefsAction(...args: Parameters<typeof savePrefsActionInner>) {
  return localize(await savePrefsActionInner(...args));
}
