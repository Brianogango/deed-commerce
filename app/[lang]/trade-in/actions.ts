"use server";

import { localize } from "@/lib/i18n/messages";

import { revalidateStore } from "@/lib/revalidate";
import { redirect } from "next/navigation";

import { getSession, sinceSignIn } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { signedUploadUrl } from "@/lib/uploads";
import { type Answers, bookTradeIn, type Device, lookupSerial, mockAdvanceTradeIn, quote, respondToOffer, type TradeInCondition } from "@/lib/erp/tradeins";
import { fullName } from "@/lib/format";

export async function lookupSerialAction(serial: string): Promise<Device | null> {
  return lookupSerial(serial.slice(0, 40));
}

function cleanDevice(d: Device): Device | null {
  const s = (v?: string) => (v ? v.trim().slice(0, 60) : undefined);
  const device = { brand: s(d.brand) ?? "", model: s(d.model) ?? "", processor: s(d.processor), memory: s(d.memory), storage: s(d.storage), soldByDeed: s(d.soldByDeed) };
  return device.brand && device.model.length >= 2 ? device : null;
}

function cleanAnswers(a: Answers): Answers | null {
  return ["good", "fair", "poor"].includes(a.condition) ? { condition: a.condition as TradeInCondition, powersOn: Boolean(a.powersOn), charger: Boolean(a.charger) } : null;
}

export async function quoteAction(device: Device, answers: Answers) {
  const d = cleanDevice(device);
  const a = cleanAnswers(answers);
  if (!d || !a) return null;
  return quote(d, a);
}

export interface BookState {
  error?: string;
}

async function bookTradeInActionInner(_prev: BookState, form: FormData): Promise<BookState> {
  const session = await getSession();
  if (!session) redirect("/sign-in?next=/trade-in");
  if (!session.customer.phone) redirect("/account/security/phone?next=/trade-in");
  let device: Device | null = null;
  let answers: Answers | null = null;
  try {
    device = cleanDevice(JSON.parse(String(form.get("device") ?? "{}")));
    answers = cleanAnswers(JSON.parse(String(form.get("answers") ?? "{}")));
  } catch {
    /* fall through */
  }
  if (!device || !answers) return { error: "Tell us about the device first." };
  const photoIds = form.getAll("photo").map(String).slice(0, 4);
  const owned = await db.upload.count({ where: { id: { in: photoIds }, customerId: session.customerId, purpose: "trade_in" } });
  if (owned < 2 || owned !== photoIds.length) return { error: "Add 2 to 4 photos: the screen, the lid and the keyboard." };
  const settlement = form.get("settlement") === "mpesa" ? "mpesa" : "store_credit";
  const q = await quote(device, answers);
  const name = fullName(session.customer) || "Deed customer";
  const photoUrls = photoIds.map((id) => signedUploadUrl(id));
  const booked = await bookTradeIn({ customerPhone: session.customer.phone!, customerName: name, device, answers, photoUrls, settlement, indicative: q.indicative }).catch(() => null);
  if (!booked) return { error: "We can't reach our after-sales system right now. Try again shortly." };
  const t = await db.tradeInRequest.create({
    data: {
      customerId: session.customerId,
      brand: device.brand,
      model: device.model,
      processor: device.processor,
      memory: device.memory,
      storage: device.storage,
      condition: { ...answers },
      photoUrls,
      erpBuyBackId: booked.buyBackId,
      number: booked.number,
      syncStatus: "SYNCED",
      indicativePrice: settlement === "store_credit" ? q.storeCredit : q.indicative,
      settlement,
      serialEntered: String(form.get("serial") ?? "").slice(0, 40) || null,
    },
  });
  redirect(`/account/trade-ins/${t.id}`);
}

async function ownTrade(id: string) {
  const s = await getSession();
  if (!s) return null;
  return db.tradeInRequest.findFirst({ where: { id, customerId: s.customerId, ...sinceSignIn(s) } });
}

export async function respondAction(id: string, accept: boolean, settlement: "store_credit" | "mpesa"): Promise<void> {
  const t = await ownTrade(id);
  if (!t?.erpBuyBackId) return;
  await respondToOffer(t.erpBuyBackId, accept, settlement);
  await db.tradeInRequest.update({ where: { id }, data: { settlement } });
  revalidateStore(`/account/trade-ins/${id}`);
}

/** Test sites only: the technician inspects, then settlement completes. */
export async function mockTradeInAction(id: string): Promise<void> {
  const t = await ownTrade(id);
  if (!t?.erpBuyBackId) return;
  mockAdvanceTradeIn(t.erpBuyBackId);
  revalidateStore(`/account/trade-ins/${id}`);
}

export async function bookTradeInAction(...args: Parameters<typeof bookTradeInActionInner>) {
  return localize(await bookTradeInActionInner(...args));
}
