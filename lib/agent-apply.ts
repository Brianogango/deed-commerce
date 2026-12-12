import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

import { db } from "./db";
import { applicationStatus, type ApplicationStatus, SHOP_TYPES, type ShopType, submitApplication } from "./erp/agent-applications";
import { ErpCommerceError } from "./erp/commerce";
import { normaliseKenyanPhone } from "./phone";
import { absoluteUrl } from "./site";
import { sendSms } from "./sms";
import { signedUploadUrl } from "./uploads";

/**
 * Deed Xpress agent applications (A5.1). The shop, owner and documents are
 * checked here and sent to the ERP, where the Xpress manager reviews them
 * (A6.4). §9: payouts only ever go to a number the applicant has proved they
 * hold: their sign-in number, or another number confirmed by an SMS code.
 */

export type ApplyField = "shopName" | "location" | "hours" | "shopType" | "shopPhoto" | "ownerName" | "idNumber" | "kraPinNumber" | "email" | "idFront" | "idBack" | "kraPin" | "permit" | "payoutPhone" | "accept" | "form";
export type ApplyErrors = Partial<Record<ApplyField, string>>;

const TOKEN_TTL_S = 30 * 60;
function secret(): string {
  return process.env.ERP_WEBHOOK_SECRET ?? (process.env.SITE_ENV === "production" ? "" : "development-only-payout-secret");
}

/** Proof, for the rest of the form, that this customer confirmed this payout number by SMS code. */
export function payoutToken(customerId: string, phone: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + TOKEN_TTL_S;
  return `${exp}.${createHmac("sha256", secret()).update(`payout:${customerId}:${phone}:${exp}`).digest("hex")}`;
}

export function payoutTokenValid(token: string, customerId: string, phone: string, now = Date.now()): boolean {
  const [exp, sig] = token.split(".");
  if (!exp || !sig || !secret() || !/^[0-9a-f]{64}$/.test(sig) || Number(exp) < Math.floor(now / 1000)) return false;
  const want = createHmac("sha256", secret()).update(`payout:${customerId}:${phone}:${exp}`).digest();
  const got = Buffer.from(sig, "hex");
  return want.length === got.length && timingSafeEqual(want, got);
}

export interface ApplyInput {
  shopName: string;
  location: string;
  lat?: string;
  lng?: string;
  hours: string;
  shopType: string;
  shopPhoto: string;
  ownerName: string;
  idNumber: string;
  kraPinNumber: string;
  email: string;
  idFront: string;
  idBack: string;
  kraPin: string;
  permit: string;
  payoutPhone: string;
  payoutToken: string;
  accept: boolean;
}

/** A KRA PIN: A (individual) or P (company), nine digits, then a letter, e.g. A012345678Z. */
export function normaliseKraPin(raw: string): string | null {
  const pin = raw.replace(/[\s-]+/g, "").toUpperCase();
  return /^[AP]\d{9}[A-Z]$/.test(pin) ? pin : null;
}

/** Kenyan national ID numbers are 7 or 8 digits (older ones 6); never all one digit or a plain run. */
export function plausibleIdNumber(id: string): boolean {
  if (!/^\d{6,9}$/.test(id) || /^(\d)\1+$/.test(id)) return false;
  return !"0123456789".includes(id) && !"9876543210".includes(id);
}

/** The customer's latest application and its status in the ERP. */
export async function myApplication(customerId: string): Promise<{ number: string; createdAt: Date; status: ApplicationStatus | null } | null> {
  const ref = await db.agentApplication.findFirst({ where: { customerId }, orderBy: { createdAt: "desc" } });
  if (!ref) return null;
  return { number: ref.number, createdAt: ref.createdAt, status: await applicationStatus(ref.erpApplicationId).catch(() => null) };
}

export async function applyToBeAgent(customer: { id: string; phone: string }, input: ApplyInput): Promise<{ ok: true; number: string } | { ok: false; errors: ApplyErrors }> {
  const e: ApplyErrors = {};
  const text = (v: string, max: number) => v.trim().slice(0, max);
  const shopName = text(input.shopName, 80);
  const location = text(input.location, 160);
  const hours = text(input.hours, 80);
  const ownerName = text(input.ownerName, 100);
  const idNumber = input.idNumber.replace(/\s+/g, "");
  const email = text(input.email, 120);
  if (shopName.length < 2) e.shopName = "Enter the shop's name.";
  if (location.length < 3) e.location = "Say where the shop is: road, area and town.";
  if (hours.length < 3) e.hours = "Enter your opening hours, e.g. Mon–Sat 8:00–20:00.";
  if (!(SHOP_TYPES as readonly string[]).includes(input.shopType)) e.shopType = "Choose the kind of shop.";
  if (ownerName.length < 3) e.ownerName = "Enter your full name, as on your ID.";
  if (!plausibleIdNumber(idNumber)) e.idNumber = "Enter your national ID number (digits only).";
  const kraPin = normaliseKraPin(input.kraPinNumber);
  if (!kraPin) e.kraPinNumber = "Enter your KRA PIN as on the certificate, like A012345678Z.";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = "That email address doesn't look right.";
  if (!input.accept) e.accept = "Please read and accept the agent agreement.";

  // Every photo and document must be one this customer uploaded for this purpose,
  // and each a different file: the same photo can't be sent as both sides of the ID.
  const docs = [["shopPhoto", "agent_shop", "Add a photo of the shopfront."], ["idFront", "agent_kyc", "Add the front of your ID."], ["idBack", "agent_kyc", "Add the back of your ID."], ["kraPin", "agent_kyc", "Add your KRA PIN certificate."], ["permit", "agent_kyc", "Add your business permit."]] as const;
  const seen = new Map<string, ApplyField>();
  for (const [k, purpose, missing] of docs) {
    const id = input[k];
    const up = id ? await db.upload.findFirst({ where: { id, customerId: customer.id, purpose }, select: { bytes: true } }) : null;
    if (!up) {
      e[k] = missing;
      continue;
    }
    const hash = createHash("sha256").update(up.bytes).digest("hex");
    const first = seen.get(hash);
    if (first) e[k] = "This is the same file as another document. Add a photo of the right document.";
    else seen.set(hash, k);
  }

  const payout = normaliseKenyanPhone(input.payoutPhone);
  if (!payout) e.payoutPhone = "Enter the M-Pesa number for payouts, like 0712 345 678.";
  else if (payout !== customer.phone && !payoutTokenValid(input.payoutToken, customer.id, payout)) e.payoutPhone = "Confirm the payout number with the code we send it.";

  if (Object.keys(e).length) return { ok: false, errors: e };

  const open = await db.agentApplication.findFirst({ where: { customerId: customer.id }, orderBy: { createdAt: "desc" } });
  if (open) {
    const st = await applicationStatus(open.erpApplicationId).catch(() => null);
    if (st?.state !== "declined") return { ok: false, errors: { form: `You've already applied (${open.number}). We'll be in touch.` } };
  }

  try {
    const lat = Number(input.lat);
    const lng = Number(input.lng);
    const pin = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 5 && lng > 33 && lng < 42 ? { lat, lng } : {};
    const sent = await submitApplication({
      applicantPhone: customer.phone,
      owner: { name: ownerName, idNumber, kraPin: kraPin!, email: email || undefined },
      shop: { name: shopName, location, ...pin, hours, type: input.shopType as ShopType, photoUrl: signedUploadUrl(input.shopPhoto) },
      documents: { idFront: signedUploadUrl(input.idFront), idBack: signedUploadUrl(input.idBack), kraPin: signedUploadUrl(input.kraPin), permit: signedUploadUrl(input.permit) },
      payoutPhone: payout!,
      // What the store has proved, for the reviewer (A6.4).
      checks: { phoneVerifiedBy: "sms_code", payoutVerifiedBy: payout === customer.phone ? "sign_in" : "sms_code" },
      acceptedTermsAt: new Date().toISOString(),
    });
    if (!sent.ok) return { ok: false, errors: sent.field === "idNumber" ? { idNumber: sent.error } : { form: sent.error } };
    const r = sent;
    await db.agentApplication.create({ data: { customerId: customer.id, erpApplicationId: r.applicationId, number: r.number } });
    await sendSms(customer.phone, `Deed Xpress: application ${r.number} received. We check documents within 2 working days, then call to book a shop visit. Follow it at ${absoluteUrl("/xpress/apply")}`);
    return { ok: true, number: r.number };
  } catch (err) {
    if (!(err instanceof ErpCommerceError)) throw err;
    console.error("[agent-apply] could not submit", err);
    return { ok: false, errors: { form: "We can't reach our system right now. Nothing was sent; try again in a few minutes." } };
  }
}

const STATUS_SMS: Partial<Record<ApplicationStatus["state"], (n: string) => string>> = {
  documents_checked: (n) => `Deed Xpress: the documents for application ${n} are checked. We'll call you to book a shop visit.`,
  visit_booked: (n) => `Deed Xpress: your shop visit for application ${n} is booked. Details at ${absoluteUrl("/xpress/apply")}`,
  training: (n) => `Deed Xpress: application ${n} passed the shop visit. Your training is ready in the agent app.`,
  approved: (n) => `Deed Xpress: welcome! Application ${n} is approved. Open the agent app at ${absoluteUrl("/xpress/app")}`,
  declined: (n) => `Deed Xpress: we couldn't approve application ${n}. See why at ${absoluteUrl("/xpress/apply")}`,
};

/** agent_application.status_changed: an SMS to the applicant at each step. */
export async function notifyApplicationStatus(erpApplicationId: string, state: ApplicationStatus["state"]): Promise<boolean> {
  const ref = await db.agentApplication.findUnique({ where: { erpApplicationId }, include: { customer: true } });
  if (!ref) return false;
  const text = STATUS_SMS[state]?.(ref.number);
  if (text && ref.customer.phone) await sendSms(ref.customer.phone, text);
  return true;
}
