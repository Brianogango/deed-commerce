"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { hashToken, maskPhone, newToken } from "@/lib/auth/tokens";
import { businessCatalogue } from "@/lib/business/catalogue";
import { createRequest, decide, routePreview } from "@/lib/business/requests";
import { can, ROLES } from "@/lib/business/roles";
import { gapMessage, routeSummary, type RouteStep } from "@/lib/business/routing";
import { getBizSession, secondFactorDone } from "@/lib/business/session";
import { db } from "@/lib/db";
import { verifyPassword, hashPassword, passwordProblem } from "@/lib/business/crypto";
import { applyCompanyStatus, resubmitOrganisation } from "@/lib/business/organisation";
import { createResetLink } from "@/lib/business/passwords";
import { clearAuthenticator } from "@/lib/business/mfa-reset";
import { ErpRefusal, NotServedError, applyForCredit, invoicePaymentStatus, payInvoiceByMpesa, payOrderByMpesa, setDocumentEmails, bookBulkRepair, createRfq, TooManyQuotationsError, getCompany, getDevices, mockDecideCredit, mockMarkPaid, mockReviewCompany, PAID_ORDERS_FOR_CREDIT, paysUpfront } from "@/lib/erp/business";
import { codeProblem, requestEmailCode, verifyEmailCode } from "@/lib/auth/email-codes";
import { requestCode, verifyCode } from "@/lib/auth/otp";
import { requestMeta } from "@/lib/auth/request";
import { maskEmail, normaliseEmail, sendEmailQuietly } from "@/lib/email";
import { normaliseKenyanPhone } from "@/lib/phone";
import { PHONE_TAKEN, phoneTaken } from "@/lib/business/phone-owner";
import { absoluteUrl } from "@/lib/site";
import { sendSms } from "@/lib/sms";
import type { Prisma } from "@prisma/client";

async function session() {
  const s = await getBizSession();
  if (!s) redirect("/b/sign-in");
  return s;
}

/** Admin actions change who can spend company money, so they need the second factor too. */
async function adminSession() {
  const s = await session();
  if (!can(s.user.roles, "admin") || !secondFactorDone(s)) throw new Error("Administrator with a verified second factor required.");
  return s;
}

const NOT_YET = "This isn't available yet: Deed is still connecting it. Call us and we'll do it for you.";
/** An ERP call the ERP doesn't serve yet becomes a plain message instead of an error page. */
async function orNotYet<T>(run: () => Promise<T>): Promise<T | { error: string }> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof NotServedError) return { error: NOT_YET };
    throw e;
  }
}

export interface ActionState {
  error?: string;
  ok?: string;
  /** A code was sent; the form asks for it next. */
  needCode?: boolean;
}

export async function previewRoute(total: number, costCentre: string, offCatalogue = false) {
  const s = await session();
  if (!s.user.organisation.erpCompanyId || total <= 0) return null;
  const p = await routePreview(s, total, costCentre, offCatalogue);
  return { summary: routeSummary(p.route), upfront: p.upfront, creditWithin: p.creditWithin, available: p.available, shortfall: p.shortfall, creditHold: p.creditHold, unassigned: p.route.filter((r) => !r.approverId).map((r) => gapMessage(r, can(s.user.roles, "admin"))), own: p.route.length === 1 && Boolean(p.route[0]!.own) && secondFactorDone(s) };
}

export async function createRequestAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const s = await session();
  let lines: { productId: string; quantity: number }[] = [];
  try {
    lines = JSON.parse(String(form.get("lines") ?? "[]"));
  } catch {
    /* empty */
  }
  const r = await createRequest(s, {
    lines,
    costCentre: String(form.get("costCentre") ?? ""),
    neededBy: String(form.get("neededBy") ?? "") || undefined,
    deliverTo: String(form.get("deliverTo") ?? "").trim(),
    reason: String(form.get("reason") ?? "").trim(),
    quotationNumber: String(form.get("quotationNumber") ?? "").trim().slice(0, 40) || undefined,
  });
  if (!r.ok) return { error: r.error };
  // The company's only approver: approved and placed at once, so show the order, not a wait for approvers.
  if (r.ordered) {
    revalidatePath("/b/orders");
    // What happens next differs: pay the proforma, wait for Deed's finance team, or nothing more to do.
    const next = r.orderStatus === "awaiting_credit_approval" ? "credit" : r.orderStatus === "awaiting_payment" ? "pay" : r.orderStatus === "awaiting_quote" ? "quote" : "";
    redirect(`/b/requests?created=${r.number}&ordered=${encodeURIComponent(r.ordered)}${next ? `&next=${next}` : ""}`);
  }
  redirect(`/b/requests?created=${r.number}`);
}

/**
 * The decided row leaves the list once the page refreshes, so on success we
 * redirect with the request number and the page shows the outcome from the DB.
 */
export async function decideAction(id: string, decision: "approve" | "decline" | "ask", note?: string, from: "/b" | "/b/approvals" = "/b/approvals"): Promise<ActionState> {
  const s = await session();
  const r = await decide(s, id, decision, note);
  if (!r.ok) return { error: r.error };
  const req = await db.purchaseRequest.findFirst({ where: { id, organisationId: s.user.organisationId }, select: { number: true } });
  revalidatePath("/b/approvals");
  revalidatePath("/b");
  redirect(`${from}?decided=${encodeURIComponent(req?.number ?? "")}`);
}

/**
 * Ask Deed for a quotation, three ways (lib/erp/business.ts RfqInput):
 *  - the free-text form: something that isn't listed;
 *  - kind "better_price": the items picked on the request, for sales to price;
 *  - kind "list": a quotation at store prices for those items, ready at once.
 * With lines, the names and prices are read from the store here: only the product and quantity come from the browser.
 */
export async function rfqAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const s = await session();
  const org = s.user.organisation;
  if (!org.erpCompanyId || org.status !== "active") return { error: "Deed is still reviewing your organisation. You can ask for quotations once it's approved." };
  if (!can(s.user.roles, "request")) return { error: "Your role can't ask for quotations." };
  const kind = form.get("quote") === "list" ? ("list" as const) : form.get("quote") === "better_price" ? ("better_price" as const) : null;
  const deliverTo = String(form.get("deliverTo") ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  const neededBy = String(form.get("neededBy") ?? "").trim();
  if (neededBy && (!/^\d{4}-\d{2}-\d{2}$/.test(neededBy) || neededBy < new Date().toISOString().slice(0, 10))) return { error: "Pick a needed-by date from today on." };

  let text = String(form.get("text") ?? "").trim().slice(0, 2000);
  let lines: { productId: string; name: string; quantity: number; unitPrice: number }[] | undefined;
  if (kind) {
    let picked: { productId: string; quantity: number }[] = [];
    try {
      picked = JSON.parse(String(form.get("lines") ?? "[]"));
    } catch {
      /* empty */
    }
    const catalogue = await businessCatalogue();
    lines = [];
    for (const l of Array.isArray(picked) ? picked.slice(0, 100) : []) {
      const item = catalogue.find((c) => c.productId === l?.productId);
      const quantity = Math.floor(Number(l?.quantity));
      if (!item || !(quantity >= 1)) continue;
      lines.push({ productId: item.erpProductId, name: item.name, quantity: Math.min(quantity, 500), unitPrice: item.price });
    }
    if (!lines.length) return { error: "Add the items and quantities first." };
    // With lines, the Reason box is the note sales read.
    text = String(form.get("reason") ?? "").replace(/\s+/g, " ").trim().slice(0, 500);
  } else if (text.length < 5) return { error: "Describe what you need." };

  let q: Awaited<ReturnType<typeof createRfq>> | { error: string };
  try {
    q = await orNotYet(() =>
      createRfq(org.erpCompanyId!, {
        text,
        ...(lines ? { lines, kind: kind!, vat: org.vatInvoices } : {}),
        contactName: s.user.name ?? undefined,
        contactEmail: s.user.email ?? undefined,
        contactPhone: s.user.phone ?? undefined,
        deliverTo: deliverTo || undefined,
        neededBy: neededBy || undefined,
      }),
    );
  } catch (e) {
    if (e instanceof TooManyQuotationsError) return { error: "Your organisation has asked for a lot of quotations today. Call Deed sales for anything more." };
    throw e;
  }
  if ("error" in q) return { error: q.error };
  // So the person who asked hears when Deed sends the price.
  await db.businessRfq.create({ data: { organisationId: s.user.organisationId, number: q.number, requesterId: s.user.id, text: (text || q.forText).slice(0, 500) } }).catch(() => {});
  revalidatePath("/b/quotations");
  if (q.status === "ready") return { ok: `Quotation ${q.number} is ready under Quotations, at store prices and valid for 7 days. Open it there to download it, or accept it to order.` };
  return { ok: kind === "list" ? `Sent to Deed sales as ${q.number}: these prices need a check before the quotation is issued. It will appear under Quotations.` : `Sent to Deed sales as ${q.number}. The quotation will appear under Quotations.` };
}

export async function bulkRepairAction(serialRefs: string[], note: string): Promise<ActionState> {
  const s = await session();
  if (!serialRefs.length) return { error: "Select the devices to repair." };
  if (!s.user.phone) return { error: "Add your mobile number under Profile first, so the workshop can call you to arrange the collection." };
  const phone = s.user.phone;
  let r: Awaited<ReturnType<typeof bookBulkRepair>> | { error: string };
  try {
    r = await orNotYet(() => bookBulkRepair(s.user.organisation.erpCompanyId!, serialRefs.slice(0, 50), note.slice(0, 500), { name: s.user.name, phone }));
  } catch (e) {
    // The ERP's own words when a device already has a repair asked for or under way.
    if (e instanceof ErpRefusal && e.status === 409 && e.reason) return { error: e.reason };
    throw e;
  }
  if ("error" in r) return { error: r.error };
  revalidatePath("/b/devices");
  revalidatePath("/b/repairs");
  return { ok: `Repair request ${r.repairRef} opened for ${serialRefs.length} ${serialRefs.length === 1 ? "device" : "devices"}. We'll call to arrange one collection; follow it under Repairs.` };
}

export async function inviteAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const s = await adminSession();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const roles = form.getAll("roles").map(String).filter((r) => (ROLES as string[]).includes(r));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a work email." };
  if (!roles.length) return { error: "Choose at least one role." };
  if (await db.businessUser.findUnique({ where: { email } })) return { error: "That person already has an account." };
  const token = newToken();
  await db.businessInvite.create({
    data: { organisationId: s.user.organisationId, email, roles, title: String(form.get("title") ?? "") || null, department: String(form.get("department") ?? "") || null, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + 7 * 86_400_000) },
  });
  revalidatePath("/b/settings");
  // Emailed to them; the admin also gets the link, to share another way if it doesn't arrive.
  const url = absoluteUrl(`/b/invite/${token}`);
  await sendEmailQuietly({ to: email, subject: `${s.user.name} invited you to Deed Business`, text: `${s.user.name} invited you to buy for ${s.user.organisation.name} on Deed Business.\n\nSet up your account here (the link works for 7 days): ${url}` });
  return { ok: url };
}

export async function addRuleAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const s = await adminSession();
  const min = Math.max(0, Math.round(Number(form.get("min") ?? 0)));
  const maxRaw = String(form.get("max") ?? "").trim();
  const max = maxRaw ? Math.round(Number(maxRaw)) : null;
  const steps = String(form.get("steps") ?? "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 4);
  const fallback = String(form.get("fallback") ?? "").trim().slice(0, 60) || null;
  if (!steps.length) return { error: "Name who approves, e.g. Department head, Finance head." };
  if (max !== null && max <= min) return { error: "The upper amount must be above the lower one." };
  await db.approvalRule.create({ data: { organisationId: s.user.organisationId, minAmount: min, maxAmount: max, offCatalogue: form.get("offCatalogue") === "on", steps, fallback } });
  revalidatePath("/b/settings");
  return { ok: "Rule added." };
}

export async function toggleRuleAction(id: string): Promise<void> {
  const s = await adminSession();
  const r = await db.approvalRule.findFirst({ where: { id, organisationId: s.user.organisationId } });
  if (r) await db.approvalRule.update({ where: { id }, data: { active: !r.active } });
  revalidatePath("/b/settings");
}

/** Who approves when nobody in the rule's steps can. Empty: no fallback. */
export async function setRuleFallbackAction(id: string, fallback: string): Promise<void> {
  const s = await adminSession();
  const value = fallback.trim().slice(0, 60) || null;
  await db.approvalRule.updateMany({ where: { id, organisationId: s.user.organisationId }, data: { fallback: value } });
  revalidatePath("/b/settings");
}

/** A4.8: deactivating a user hands their pending approvals to their delegate. */
export async function deactivateUserAction(userId: string, delegateId: string): Promise<ActionState> {
  const s = await adminSession();
  if (userId === s.user.id) return { error: "You can't deactivate yourself." };
  const [user, delegate] = await Promise.all([
    db.businessUser.findFirst({ where: { id: userId, organisationId: s.user.organisationId } }),
    db.businessUser.findFirst({ where: { id: delegateId, organisationId: s.user.organisationId, active: true } }),
  ]);
  if (!user || !delegate) return { error: "Choose an active delegate." };
  await db.businessUser.update({ where: { id: userId }, data: { active: false, delegateId } });
  await db.businessSession.updateMany({ where: { userId }, data: { revokedAt: new Date() } });
  const pending = await db.purchaseRequest.findMany({ where: { organisationId: s.user.organisationId, state: "pending" } });
  for (const p of pending) {
    const route = p.route as unknown as RouteStep[];
    let changed = false;
    for (const step of route) if (step.status !== "approved" && step.approverId === userId) {
      step.approverId = delegate.id;
      step.approverName = delegate.name;
      changed = true;
    }
    if (changed) await db.purchaseRequest.update({ where: { id: p.id }, data: { route: route as unknown as Prisma.InputJsonValue } });
  }
  revalidatePath("/b/settings");
  return { ok: `${user.name} deactivated. Pending approvals moved to ${delegate.name}.` };
}

/** Lost phone: an administrator resets a user's authenticator after checking it's them. */
export async function resetMfaAction(userId: string): Promise<ActionState> {
  const s = await adminSession();
  const u = await db.businessUser.findFirst({ where: { id: userId, organisationId: s.user.organisationId } });
  if (!u) return { error: "Unknown user." };
  await clearAuthenticator(userId);
  revalidatePath("/b/settings");
  return { ok: `${u.name} will set up a new authenticator at their next sign-in.` };
}

/** An administrator makes a one-time password reset link for a colleague (no email provider yet). */
export async function resetLinkAction(userId: string): Promise<ActionState> {
  const s = await adminSession();
  const r = await createResetLink(s.user.id, s.user.organisationId, userId);
  if (!r.ok) return { error: r.error };
  return { ok: `Reset link for ${r.name} (valid 24 hours, works once; share it with them directly): ${r.url}` };
}

// ------------------------------------------------------------------ my profile

const BIZ_PHONE = "deed_biz_new_phone";
const BIZ_EMAIL = "deed_biz_new_email";
const pendingCookie = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/b", maxAge: 15 * 60 };

/**
 * Name and mobile number. A new number needs the password and then a code sent
 * to that number, because reset codes go there; the user is told by email.
 */
export async function updateProfileAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const s = await session();
  const jar = await cookies();
  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  if (name.length < 2) return { error: "Enter your name." };

  const code = String(form.get("code") ?? "").replace(/\D/g, "");
  const pending = jar.get(BIZ_PHONE)?.value?.split("|");
  if (code && pending?.[0] === s.user.id && pending[1]) {
    const phone = pending[1];
    if (await phoneTaken(phone, s.user.id)) return { error: PHONE_TAKEN };
    const r = await verifyCode(phone, code, "BUSINESS_PHONE_CHANGE");
    if (!r.ok) return { error: codeProblem(r), needCode: r.reason === "wrong" };
    const old = s.user.phone;
    await db.businessUser.update({ where: { id: s.user.id }, data: { name, phone } });
    jar.delete({ name: BIZ_PHONE, path: "/b" });
    if (old) await sendSms(old, `The mobile number on your Deed Business account was changed to ${maskPhone(phone)}. If this wasn't you, call Deed right away.`).catch(() => null);
    await sendEmailQuietly({ to: s.user.email, subject: "Your Deed Business mobile number was changed", text: `The mobile number on your Deed Business account is now ${maskPhone(phone)}. Password reset codes go there from now on.\n\nIf this wasn't you, change your password and tell your administrator right away.` });
    revalidatePath("/b", "layout");
    return { ok: "Saved. Your new number is confirmed." };
  }

  const phone = normaliseKenyanPhone(String(form.get("phone") ?? ""));
  if (!phone) return { error: "Enter a Kenyan mobile number." };
  if (phone === s.user.phone) {
    await db.businessUser.update({ where: { id: s.user.id }, data: { name } });
    revalidatePath("/b", "layout");
    return { ok: "Saved." };
  }
  if (await phoneTaken(phone, s.user.id)) return { error: PHONE_TAKEN };
  // The phone is where reset codes go, so changing it needs the password and a code to the new number.
  if (!verifyPassword(String(form.get("password") ?? ""), s.user.passwordHash)) return { error: "Enter your current password to change your phone." };
  const r = await requestCode(phone, (await requestMeta()).ip, "BUSINESS_PHONE_CHANGE");
  if (!r.ok) return { error: "Too many codes for this number. Try again in a few minutes." };
  jar.set(BIZ_PHONE, `${s.user.id}|${phone}`, pendingCookie);
  return { ok: `We texted a code to ${maskPhone(phone)}. Enter it to confirm the new number.`, needCode: true };
}

/**
 * The work email you sign in with. Needs the password, then a code sent to the new
 * address. The old address and the phone are told, and other devices signed out.
 */
export async function changeEmailAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const s = await session();
  const jar = await cookies();
  const code = String(form.get("code") ?? "").replace(/\D/g, "");
  const pending = jar.get(BIZ_EMAIL)?.value?.split("|");
  if (code && pending?.[0] === s.user.id && pending[1]) {
    const email = pending[1];
    const r = await verifyEmailCode(email, code, "BUSINESS_EMAIL_CHANGE");
    if (!r.ok) return { error: codeProblem(r), needCode: r.reason === "wrong" };
    if (await db.businessUser.findUnique({ where: { email } })) return { error: "That email already has a Deed Business account." };
    const old = s.user.email;
    await db.businessUser.update({ where: { id: s.user.id }, data: { email } });
    await db.businessSession.updateMany({ where: { userId: s.user.id, id: { not: s.id }, revokedAt: null }, data: { revokedAt: new Date() } });
    jar.delete({ name: BIZ_EMAIL, path: "/b" });
    await sendEmailQuietly({ to: old, subject: "Your Deed Business sign-in email was changed", text: `Your Deed Business account now signs in with ${maskEmail(email)}, not this address. Other devices were signed out.\n\nIf this wasn't you, tell your administrator right away.` });
    if (s.user.phone) await sendSms(s.user.phone, `Your Deed Business sign-in email was changed to ${maskEmail(email)}. If this wasn't you, tell your administrator right away.`).catch(() => null);
    revalidatePath("/b", "layout");
    return { ok: `Done. Sign in with ${email} from now on.` };
  }
  const email = normaliseEmail(form.get("email"));
  if (!email) return { error: "Enter your new work email." };
  if (email === s.user.email) return { error: "That's already your sign-in email." };
  if (!verifyPassword(String(form.get("password") ?? ""), s.user.passwordHash)) return { error: "Your current password didn't match." };
  if (await db.businessUser.findUnique({ where: { email } })) return { error: "That email already has a Deed Business account." };
  const r = await requestEmailCode(email, (await requestMeta()).ip, "BUSINESS_EMAIL_CHANGE");
  if (!r.ok) return { error: "Too many codes for this email. Try again in a few minutes." };
  jar.set(BIZ_EMAIL, `${s.user.id}|${email}`, pendingCookie);
  return { ok: `We emailed a code to ${email}. Enter it to confirm.`, needCode: true };
}

export async function changePasswordAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const s = await session();
  const next = String(form.get("next") ?? "");
  if (!verifyPassword(String(form.get("current") ?? ""), s.user.passwordHash)) return { error: "Your current password didn't match." };
  const pw = passwordProblem(next);
  if (pw) return { error: pw };
  await db.businessUser.update({ where: { id: s.user.id }, data: { passwordHash: hashPassword(next) } });
  // Other devices signed in with the old password are signed out; this one stays.
  await db.businessSession.updateMany({ where: { userId: s.user.id, id: { not: s.id }, revokedAt: null }, data: { revokedAt: new Date() } });
  return { ok: "Password changed. Other devices were signed out." };
}

// ------------------------------------------------------------------ company

export async function updateCompanyAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const s = await adminSession();
  const address = String(form.get("address") ?? "").trim().slice(0, 200);
  if (address.length < 5) return { error: "Enter the registered office address." };
  await db.organisation.update({ where: { id: s.user.organisationId }, data: { address } });
  revalidatePath("/b/company");
  return { ok: "Saved." };
}

export async function addAddressAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const s = await adminSession();
  const label = String(form.get("label") ?? "").trim().slice(0, 40);
  const address = String(form.get("address") ?? "").trim().slice(0, 200);
  if (label.length < 2) return { error: "Name the address, e.g. Head office." };
  if (address.length < 5) return { error: "Enter the delivery address." };
  if (await db.businessAddress.findFirst({ where: { organisationId: s.user.organisationId, address } })) return { error: "That address is already on the list." };
  await db.businessAddress.create({ data: { organisationId: s.user.organisationId, label, address } });
  revalidatePath("/b/company");
  return { ok: `${label} added.` };
}

export async function removeAddressAction(form: FormData): Promise<void> {
  const s = await adminSession();
  await db.businessAddress.deleteMany({ where: { id: String(form.get("id") ?? ""), organisationId: s.user.organisationId } });
  revalidatePath("/b/company");
}

/** After Deed declined the registration, an administrator corrects the details and sends them again. */
export async function resubmitOrgAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const s = await adminSession();
  const r = await resubmitOrganisation(s.user.organisationId, { name: String(form.get("name") ?? ""), kraPin: String(form.get("kraPin") ?? ""), registrationNumber: String(form.get("registrationNumber") ?? "") });
  if (!r.ok) return { error: r.error };
  revalidatePath("/b", "layout");
  return { ok: "Sent back to Deed for review." };
}

// ------------------------------------------------------------------ credit

/** Apply for a credit line once the organisation has paid enough orders upfront. Finance or an administrator, past the second factor. */
export async function applyCreditAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const s = await session();
  if (!(can(s.user.roles, "pay") || can(s.user.roles, "admin")) || !secondFactorDone(s)) return { error: "Only finance or an administrator can apply for credit." };
  const id = s.user.organisation.erpCompanyId;
  if (!id || s.user.organisation.status !== "active") return { error: "Deed is still reviewing your organisation." };
  const company = await getCompany(id);
  if (!paysUpfront(company)) return { error: "Your organisation already has a credit line." };
  if (company.paidOrders < PAID_ORDERS_FOR_CREDIT) return { error: `Credit opens after ${PAID_ORDERS_FOR_CREDIT} paid orders. You have ${company.paidOrders}.` };
  if (company.creditApplication?.status === "under_review") return { error: "Your application is already with Deed." };
  const requestedLimit = Math.round(Number(String(form.get("limit") ?? "").replace(/[^\d]/g, "")));
  const termsDays = form.get("terms") === "60" ? 60 : 30;
  const contactName = String(form.get("contactName") ?? "").trim().slice(0, 120);
  const contactPhone = normaliseKenyanPhone(String(form.get("contactPhone") ?? ""));
  if (!(requestedLimit >= 50_000 && requestedLimit <= 50_000_000)) return { error: "Enter a limit between KES 50,000 and 50,000,000." };
  if (contactName.length < 2 || !contactPhone) return { error: "Name who Deed should call in finance, with a Kenyan mobile number." };
  if (form.get("agree") !== "on") return { error: "Confirm you can agree credit terms for the organisation." };
  await applyForCredit(id, { requestedLimit, termsDays, contactName, contactPhone, note: String(form.get("note") ?? "").trim().slice(0, 500) || undefined });
  revalidatePath("/b/credit");
  revalidatePath("/b");
  // The page now shows the application and the link to Deed's full form.
  redirect("/b/credit?started=1");
}

// ------------------------------------------------------------------ test sites only

/** Test sites only: Deed reviews the organisation (the live site hears from the ERP). */
export async function mockReviewOrgAction(decision: "active" | "declined"): Promise<void> {
  const s = await session();
  const id = s.user.organisation.erpCompanyId;
  if (!id) return;
  const reason = decision === "declined" ? "We couldn't match the KRA PIN to the company name. Check both and send them again." : undefined;
  mockReviewCompany(id, decision, reason);
  await applyCompanyStatus(id, decision, reason);
  revalidatePath("/b", "layout");
}

/** Test sites only: an upfront payment reaches Deed. */
export async function mockMarkPaidAction(orderNumber: string): Promise<void> {
  const s = await session();
  if (s.user.organisation.erpCompanyId) mockMarkPaid(s.user.organisation.erpCompanyId, orderNumber);
  revalidatePath("/b", "layout");
}

/** Test sites only: Deed decides the credit application. */
export async function mockDecideCreditAction(approve: boolean): Promise<void> {
  const s = await session();
  if (s.user.organisation.erpCompanyId) mockDecideCredit(s.user.organisation.erpCompanyId, approve);
  revalidatePath("/b", "layout");
}

// ---------------------------------------------------------------- paying invoices and documents by email

export type PayStart = { paymentRef: string; amount: number } | { error: string };

/** Statements → Pay: an M-Pesa prompt for an open invoice (finance and administrators). */
export async function payInvoiceAction(invoiceNumber: string, phoneRaw: string, amountRaw: string): Promise<PayStart> {
  const s = await session();
  if (!can(s.user.roles, "pay")) return { error: "Only finance and administrators can pay invoices." };
  const companyId = s.user.organisation.erpCompanyId;
  if (!companyId) return { error: NOT_YET };
  const phone = normaliseKenyanPhone(phoneRaw);
  if (!phone) return { error: "Enter the Safaricom number to send the M-Pesa prompt to." };
  const amount = amountRaw.trim() ? Math.round(Number(amountRaw.replace(/[,\s]/g, ""))) : undefined;
  if (amount !== undefined && (!Number.isFinite(amount) || amount < 10)) return { error: "Enter an amount of at least KES 10." };
  try {
    const r = await payInvoiceByMpesa(companyId, invoiceNumber.slice(0, 30), phone, amount);
    await db.businessInvoicePayment.create({ data: { ref: r.paymentRef, organisationId: s.user.organisationId, invoiceNumber, userId: s.user.id, amount: Math.round(r.amount) } });
    return r;
  } catch (e) {
    if (e instanceof NotServedError) return { error: NOT_YET };
    if (e instanceof ErpRefusal && e.reason) return { error: e.reason };
    console.error("[business] invoice M-Pesa prompt failed", e);
    return { error: "We couldn't send the M-Pesa prompt just now. Try again, or pay by paybill or bank transfer." };
  }
}

/** Orders → Pay: an M-Pesa prompt for an approved order paid upfront, for its whole proforma. */
export async function payOrderAction(orderNumber: string, phoneRaw: string): Promise<PayStart> {
  const s = await session();
  if (!can(s.user.roles, "pay")) return { error: "Only finance and administrators can pay orders." };
  const companyId = s.user.organisation.erpCompanyId;
  if (!companyId) return { error: NOT_YET };
  const phone = normaliseKenyanPhone(phoneRaw);
  if (!phone) return { error: "Enter the Safaricom number to send the M-Pesa prompt to." };
  try {
    const r = await payOrderByMpesa(companyId, orderNumber.slice(0, 40), phone);
    await db.businessInvoicePayment.create({ data: { ref: r.paymentRef, organisationId: s.user.organisationId, invoiceNumber: r.invoiceNumber, userId: s.user.id, amount: Math.round(r.amount) } });
    return { paymentRef: r.paymentRef, amount: r.amount };
  } catch (e) {
    if (e instanceof NotServedError) return { error: NOT_YET };
    if (e instanceof ErpRefusal && e.reason) return { error: e.reason };
    console.error("[business] order M-Pesa prompt failed", e);
    return { error: "We couldn't send the M-Pesa prompt just now. Try again, or pay by paybill or bank transfer." };
  }
}

/** Where the prompt stands (the page asks every few seconds until it is answered). */
export async function invoicePaymentAction(paymentRef: string) {
  const s = await session();
  const mine = await db.businessInvoicePayment.findFirst({ where: { ref: paymentRef, organisationId: s.user.organisationId }, select: { ref: true } });
  const companyId = s.user.organisation.erpCompanyId;
  if (!mine || !companyId) return null;
  const r = await invoicePaymentStatus(companyId, paymentRef).catch(() => null);
  if (r?.status === "booked") {
    revalidatePath("/b/statements");
    revalidatePath("/b/orders");
  }
  return r;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Company → Documents by email: up to five addresses for invoices, statements and updates. */
export async function saveDocEmailsAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const s = await adminSession();
  const emails = [
    ...new Set(
      String(form.get("emails") ?? "")
        .split(/[\s,;]+/)
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  if (emails.length > 5) return { error: "Up to five email addresses." };
  const bad = emails.find((e) => e.length > 120 || !EMAIL.test(e));
  if (bad) return { error: `${bad} isn't an email address.` };
  const companyId = s.user.organisation.erpCompanyId;
  if (companyId) {
    const r = await orNotYet(() => setDocumentEmails(companyId, emails));
    if (r && typeof r === "object" && "error" in r) return r;
  }
  await db.organisation.update({ where: { id: s.user.organisationId }, data: { docEmails: emails } });
  revalidatePath("/b/company");
  return { ok: emails.length ? `Saved. Invoices, statements and updates go to ${emails.join(", ")}.` : "Saved. Documents go to the company email Deed holds." };
}

/** Company → VAT invoices: an administrator turns 16% VAT on the company's orders on or off. */
export async function setVatInvoicesAction(form: FormData): Promise<void> {
  const s = await adminSession();
  await db.organisation.update({ where: { id: s.user.organisationId }, data: { vatInvoices: form.get("on") === "1" } });
  revalidatePath("/b/company");
  revalidatePath("/b/requests/new");
}
