"use server";

import { localize } from "@/lib/i18n/messages";

import { redirect } from "next/navigation";

import { accountScope } from "@/lib/account";
import { db } from "@/lib/db";
import { signedUploadUrl } from "@/lib/uploads";
import { mockAdvanceReturn } from "@/lib/erp/commerce";
import type { Resolution, ReturnReason } from "@/lib/return-rules";
import { applyReturnEvent, createReturn } from "@/lib/returns";

export interface ReturnFormState {
  error?: string;
}

async function submitReturnInner(_prev: ReturnFormState, form: FormData): Promise<ReturnFormState> {
  const number = String(form.get("order") ?? "");
  const { session, orderWhere } = await accountScope(`/account/returns/new?order=${number}`);
  const lines = form
    .getAll("item")
    .map(String)
    .map((itemId) => ({ itemId, quantity: Number(form.get(`qty_${itemId}`) ?? 1) || 1 }));
  const reason = String(form.get("reason")) as ReturnReason;
  const resolution = String(form.get("resolution")) as Resolution;
  if (!["damaged", "defective", "unwanted"].includes(reason)) return { error: "Tell us what's wrong." };
  if (!["refund", "replace"].includes(resolution)) return { error: "Choose what you'd like." };
  const photoIds = form.getAll("photo").map(String).slice(0, 4);
  if (photoIds.length) {
    const owned = await db.upload.count({ where: { id: { in: photoIds }, customerId: session.customerId, purpose: "return" } });
    if (owned !== photoIds.length) return { error: "Add the photos again, please." };
  }
  if ((reason === "damaged" || reason === "defective") && !photoIds.length) return { error: "Add at least one photo of the fault." };
  const r = await createReturn(orderWhere, session.customerId, number, { lines, reason, resolution, note: String(form.get("note") ?? ""), photoUrls: photoIds.map((id) => signedUploadUrl(id)) });
  if (!r.ok) return { error: r.error };
  redirect(`/account/returns/${r.returnId}`);
}

/** Test sites only: move a return one step, as ERP After-sales staff would. */
export async function mockAdvanceReturnAction(id: string): Promise<void> {
  const { orderWhere } = await accountScope("/account/returns");
  const r = await db.returnRequest.findFirst({ where: { id, order: orderWhere } });
  if (!r?.erpReturnId) return;
  const e = mockAdvanceReturn(r.erpReturnId);
  if (e) await applyReturnEvent(e);
}

export async function submitReturn(...args: Parameters<typeof submitReturnInner>) {
  return localize(await submitReturnInner(...args));
}
