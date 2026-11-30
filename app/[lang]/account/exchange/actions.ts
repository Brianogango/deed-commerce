"use server";

import { localize } from "@/lib/i18n/messages";

import { revalidateStore } from "@/lib/revalidate";
import { redirect } from "next/navigation";

import { accountScope } from "@/lib/account";
import { db } from "@/lib/db";
import { mockAdvanceExchange } from "@/lib/erp/exchanges";
import { applyExchangeState, requestExchange } from "@/lib/exchanges";

async function requestExchangeActionInner(_prev: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const { session, orderWhere } = await accountScope("/account/exchange");
  const r = await requestExchange(session.customerId, orderWhere, String(form.get("item") ?? ""), String(form.get("newProduct") ?? ""), form.get("unmarked") === "on");
  if (!r.ok) return { error: r.error };
  redirect(`/account/exchange/${r.id}`);
}

/** Test sites only: play ERP staff approving, completing or declining. */
export async function mockExchangeAction(id: string, decline: boolean): Promise<void> {
  const { session } = await accountScope("/account/exchange");
  const x = await db.exchangeRequest.findFirst({ where: { id, customerId: session.customerId } });
  if (!x) return;
  const next = mockAdvanceExchange(x.erpExchangeId, decline);
  if (next) await applyExchangeState(x.erpExchangeId, next.state, next.note);
  revalidateStore(`/account/exchange/${id}`);
}

export async function requestExchangeAction(...args: Parameters<typeof requestExchangeActionInner>) {
  return localize(await requestExchangeActionInner(...args));
}
