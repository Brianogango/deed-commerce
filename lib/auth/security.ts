import "server-only";

import type { Customer, Session } from "@prisma/client";

import { db } from "../db";
import { maskEmail, sendEmailQuietly } from "../email";
import { erpPhoneChange } from "../erp/accounts";
import { absoluteUrl, site } from "../site";
import { sendSms } from "../sms";
import { RECYCLED_AFTER_MS } from "./session";
import { hashToken, maskPhone, newToken } from "./tokens";

/**
 * The account is the customer's id; the phone number is one way in. This file
 * holds the rules that keep that safe:
 *
 * - Sensitive changes (phone, email, passkeys) need proof within 10 minutes.
 *   Once an account has a passkey or a verified email, that proof must be the
 *   passkey or an email code: an SMS code alone isn't enough, so a stolen or
 *   swapped SIM can't take the account over.
 * - Every change is told to the owner on the old and new channels, with a
 *   "Not you?" link that locks the account.
 * - A locked account can't be opened with an SMS code, only with a passkey or
 *   email that was on it before the change, or by staff after an ID check.
 */

export const REAUTH_WINDOW_MS = 10 * 60_000;
/** "Not you?" links work this long; changes made this recently are undone by a lock. */
export const LINK_DAYS = 7;

export function recentlyVerified(session: Pick<Session, "reauthAt">): boolean {
  return Boolean(session.reauthAt && Date.now() - session.reauthAt.getTime() < REAUTH_WINDOW_MS);
}

export async function markVerified(sessionId: string): Promise<void> {
  await db.session.update({ where: { id: sessionId }, data: { reauthAt: new Date() } });
}

export interface Factors {
  passkeys: number;
  /** The verified email, if any. */
  email: string | null;
  /** True when an SMS code to the current number is enough to prove it's you. */
  smsAllowed: boolean;
}

export async function factorsOf(customer: Pick<Customer, "id" | "email" | "emailVerifiedAt"> & { phone?: string | null }): Promise<Factors> {
  const passkeys = await db.passkey.count({ where: { customerId: customer.id } });
  const email = customer.emailVerifiedAt && customer.email ? customer.email : null;
  // An SMS code proves it's you only when nothing stronger is on the account, and there's a number to text.
  return { passkeys, email, smsAllowed: !passkeys && !email && customer.phone !== null };
}

/** A one-time "Not you?" link that lets the owner lock the account. */
export async function securityLink(customerId: string, kind: "phone_changed" | "new_device" | "email_changed" | "passkey_added"): Promise<string> {
  const token = newToken();
  await db.securityLink.create({ data: { customerId, kind, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + LINK_DAYS * 86_400_000) } });
  return absoluteUrl(`/lock/${token}`);
}

export async function linkFor(token: string) {
  const link = await db.securityLink.findUnique({ where: { tokenHash: hashToken(token) }, include: { customer: { select: { id: true, phone: true, lockedAt: true } } } });
  if (!link || link.usedAt || link.expiresAt.getTime() < Date.now()) return null;
  return link;
}

/**
 * Lock the account: everyone is signed out, and passkeys and an email added in the
 * last 7 days are taken off (whoever made the change may have added them).
 */
export async function lockAccount(customerId: string): Promise<void> {
  const since = new Date(Date.now() - LINK_DAYS * 86_400_000);
  const c = await db.customer.findUnique({ where: { id: customerId }, select: { emailVerifiedAt: true } });
  await db.$transaction([
    db.customer.update({ where: { id: customerId }, data: { lockedAt: new Date(), ...(c?.emailVerifiedAt && c.emailVerifiedAt > since ? { emailVerifiedAt: null } : {}) } }),
    db.session.updateMany({ where: { customerId, revokedAt: null }, data: { revokedAt: new Date() } }),
    db.passkey.deleteMany({ where: { customerId, createdAt: { gt: since } } }),
  ]);
}

export async function lockFromLink(token: string): Promise<boolean> {
  const link = await linkFor(token);
  if (!link) return false;
  await db.securityLink.update({ where: { id: link.id }, data: { usedAt: new Date() } });
  await lockAccount(link.customerId);
  console.warn(`[security] account ${link.customerId} locked by its owner from a ${link.kind} alert`);
  return true;
}

/** Signing in with a passkey or email that survived the lock means it's the owner: the lock comes off. */
export async function unlockOnStrongSignIn(customer: Pick<Customer, "id" | "lockedAt">): Promise<void> {
  if (customer.lockedAt) await db.customer.update({ where: { id: customer.id }, data: { lockedAt: null } });
}

async function smsQuietly(phone: string, text: string) {
  await sendSms(phone, text).catch((e) => console.warn(`[security] SMS alert not sent: ${(e as Error).message}`));
}

function deviceName(ua: string | null): string {
  if (!ua) return "a browser";
  const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iPhone" : /Windows/i.test(ua) ? "Windows" : /Mac OS X/i.test(ua) ? "Mac" : /Linux/i.test(ua) ? "Linux" : "";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "a browser";
  return os ? `${browser} on ${os}` : browser;
}

/**
 * New-device alert: the first sign-in on a phone or computer this account hasn't used.
 * Agents get an SMS (their point and payouts are at stake); everyone with a verified email gets an email.
 */
export async function alertIfNewDevice(customer: Pick<Customer, "id" | "phone" | "email" | "emailVerifiedAt" | "erpAgentId">, deviceId: string, userAgent: string | null): Promise<void> {
  const [seen, any] = await Promise.all([
    db.session.count({ where: { customerId: customer.id, deviceId } }),
    db.session.count({ where: { customerId: customer.id } }),
  ]);
  // The first sign-in ever isn't news; this device having been used before isn't either.
  if (seen > 1 || any <= 1) return;
  const device = deviceName(userAgent);
  const email = customer.emailVerifiedAt && customer.email ? customer.email : null;
  if (!email && !customer.erpAgentId) return;
  const link = await securityLink(customer.id, "new_device");
  if (customer.erpAgentId && customer.phone) await smsQuietly(customer.phone, `New sign-in to your Deed agent account on ${device}. Not you? Lock your account: ${link}`);
  if (email) {
    await sendEmailQuietly({
      to: email,
      subject: "New sign-in to your Deed account",
      text: `Someone just signed in to your Deed account on ${device}.\n\nIf this was you, there's nothing to do.\n\nIf it wasn't, lock your account now. Everyone will be signed out, and only you can open it again: ${link}`,
    });
  }
}

export type ChangePhoneResult = { ok: true } | { ok: false; error: string };

/**
 * True when an account holds nothing: a number that signed in once and never bought or saved anything.
 * With `ignoreEmail`, an account opened by email or Google that holds nothing else counts as empty too.
 */
export async function isEmptyAccount(customerId: string, ignoreEmail = false): Promise<boolean> {
  const c = await db.customer.findUnique({
    where: { id: customerId },
    select: {
      erpAgentId: true,
      emailVerifiedAt: true,
      _count: { select: { orders: true, addresses: true, plans: true, tradeIns: true, returns: true, tickets: true, agentApplications: true, financing: true, passkeys: true, quotes: true, exchanges: true, reviews: true } },
    },
  });
  if (!c || c.erpAgentId || (c.emailVerifiedAt && !ignoreEmail)) return false;
  return Object.values(c._count).every((n) => n === 0);
}

/**
 * Moves an account to a new number. The caller has already checked that the
 * person proved it's them and that the new number is theirs (or, for staff,
 * checked their ID). Everyone else is signed out and the owner is told on both
 * numbers and by email.
 */
export async function changePhone(opts: { customerId: string; newPhone: string; by: "self" | "staff"; staffName?: string | null; keepSessionId?: string | null; erpAlreadyMoved?: boolean }): Promise<ChangePhoneResult> {
  const customer = await db.customer.findUnique({ where: { id: opts.customerId } });
  if (!customer) return { ok: false, error: "Unknown account." };
  const oldPhone = customer.phone;
  if (opts.newPhone === oldPhone) return { ok: false, error: "That's already the number on your account." };

  const taken = await db.customer.findUnique({ where: { phone: opts.newPhone }, select: { id: true } });
  if (taken) {
    // Signing in with the new number before changing it makes an empty account; that one can go.
    if (!(await isEmptyAccount(taken.id))) {
      return { ok: false, error: "That number already has its own Deed account with orders or saved details. Visit a Deed shop with your ID and we'll sort it out." };
    }
    await db.customer.delete({ where: { id: taken.id } });
  }

  const now = new Date();
  // An email or Google account adding its first number: nothing moves, so no one else is signed out.
  if (!oldPhone) {
    await db.customer.update({ where: { id: customer.id }, data: { phone: opts.newPhone, lastActiveAt: now } });
    await smsQuietly(opts.newPhone, `This number is now on your Deed account. You can sign in with it too.`);
    // The ERP contact made at sign-up gets the phone.
    (await import("../erp-contact")).syncErpContactLater(customer.id);
    return { ok: true };
  }
  await db.$transaction([
    db.customer.update({ where: { id: customer.id }, data: { phone: opts.newPhone, lastActiveAt: now, ...(opts.by === "staff" ? { lockedAt: null } : {}) } }),
    db.phoneChange.create({ data: { customerId: customer.id, oldPhone, newPhone: opts.newPhone, by: opts.by, staffName: opts.staffName ?? null } }),
    db.session.updateMany({ where: { customerId: customer.id, revokedAt: null, ...(opts.keepSessionId ? { id: { not: opts.keepSessionId } } : {}) }, data: { revokedAt: now } }),
    // Codes sent to the old number stop working.
    db.otpCode.updateMany({ where: { phone: oldPhone, consumedAt: null }, data: { consumedAt: now } }),
  ]);

  const masked = maskPhone(opts.newPhone);
  const email = customer.emailVerifiedAt && customer.email ? customer.email : null;
  if (opts.by === "self") {
    const link = await securityLink(customer.id, "phone_changed");
    await smsQuietly(oldPhone, `The number on your Deed account was changed to ${masked}. Not you? Lock your account now: ${link}`);
    if (email) {
      await sendEmailQuietly({
        to: email,
        subject: "Your Deed phone number was changed",
        text: `The phone number on your Deed account was changed from ${maskPhone(oldPhone)} to ${masked}. Other devices were signed out.\n\nIf this wasn't you, lock your account now: ${link}`,
      });
    }
  } else {
    // A staff change follows a lost phone: the old SIM may not be the owner's any more, so it gets no lock link.
    await smsQuietly(oldPhone, `The Deed account that used this number has moved to a new number at a Deed shop. If you have questions, call Deed on ${site.phoneDisplay}.`);
    if (email) await sendEmailQuietly({ to: email, subject: "Your Deed phone number was changed at a Deed shop", text: `At your request, Deed staff moved your account to ${masked} after checking your ID. If you didn't ask for this, call Deed right away.` });
  }
  await smsQuietly(opts.newPhone, `This is now the number on your Deed account. You can sign in with it from now on.`);

  const synced = opts.erpAlreadyMoved || (await erpPhoneChange({ oldPhone, newPhone: opts.newPhone, agentId: customer.erpAgentId, by: opts.by, staffName: opts.staffName }));
  if (synced) await db.phoneChange.updateMany({ where: { customerId: customer.id, newPhone: opts.newPhone, erpSynced: false }, data: { erpSynced: true } });
  return { ok: true };
}

/** Phone changes the ERP hasn't heard about yet (it was down): sent again, oldest first. */
export async function resendPhoneChanges(customerId: string): Promise<boolean> {
  const pending = await db.phoneChange.findMany({ where: { customerId, erpSynced: false }, orderBy: { createdAt: "asc" }, include: { customer: { select: { erpAgentId: true } } } });
  for (const p of pending) {
    const ok = await erpPhoneChange({ oldPhone: p.oldPhone, newPhone: p.newPhone, agentId: p.customer.erpAgentId, by: p.by === "staff" ? "staff" : "self", staffName: p.staffName });
    if (!ok) return false;
    await db.phoneChange.update({ where: { id: p.id }, data: { erpSynced: true } });
  }
  return true;
}

/** Alerts for a newly verified email or a new passkey: told on the phone and on the (old) email. */
export async function alertFactorAdded(customer: Pick<Customer, "id" | "phone" | "email" | "emailVerifiedAt">, kind: "email_changed" | "passkey_added", detail: string, oldEmail?: string | null): Promise<void> {
  const link = await securityLink(customer.id, kind);
  const what = kind === "passkey_added" ? `A passkey (${detail}) was added to your Deed account` : `${maskEmail(detail)} is now the email on your Deed account`;
  if (customer.phone) await smsQuietly(customer.phone, `${what}. Not you? Lock your account: ${link}`);
  const to = oldEmail ?? (customer.emailVerifiedAt && customer.email ? customer.email : null);
  if (to && to !== detail) await sendEmailQuietly({ to, subject: "A security change on your Deed account", text: `${what}.\n\nIf this wasn't you, lock your account now: ${link}` });
}

/**
 * Staff at a Deed shop checked the customer's ID and moved them to a new number in the
 * ERP (customer.phone_moved). The store account follows. Returns false only when the
 * move can't be made (the new number holds another account with history).
 */
export async function applyStaffPhoneMove(d: { oldPhone: string; newPhone: string; staffName: string | null; agentId: string | null }): Promise<boolean> {
  const customer =
    (d.agentId ? await db.customer.findUnique({ where: { erpAgentId: d.agentId }, select: { id: true, phone: true } }) : null) ??
    (await db.customer.findUnique({ where: { phone: d.oldPhone }, select: { id: true, phone: true } }));
  // No store account on that number: nothing to move.
  if (!customer) return true;
  if (customer.phone === d.newPhone) return true;
  const r = await changePhone({ customerId: customer.id, newPhone: d.newPhone, by: "staff", staffName: d.staffName, erpAlreadyMoved: true });
  if (!r.ok) console.warn(`[security] staff move for account ${customer.id} not applied: ${r.error}`);
  return r.ok;
}

export type JoinResult = { ok: true; customerId: string } | { ok: false; error: string };

const JOIN_LOCKED = "This number's Deed account is locked for its owner's safety. Sign in with its passkey or confirmed email, or visit a Deed shop with your ID.";
const JOIN_IDLE = "This number's Deed account hasn't been used for a long time, so we need to check it's yours. Sign in with the number instead, or visit a Deed shop with your ID.";
const JOIN_PROTECTED = "This number's Deed account is protected by a passkey or a confirmed email. Sign in with the number and confirm it's you there, or visit a Deed shop with your ID.";

/**
 * The customer proved both their email (or Google) and a number that already has a Deed account:
 * when the email account holds nothing yet, its sign-in moves onto the number's account, so they
 * keep their orders and can sign in either way. The email account is left empty, not deleted.
 * When both hold orders or saved details, nothing moves.
 */
export async function joinPhoneAccount(fromCustomerId: string, phone: string): Promise<JoinResult> {
  const [from, to] = await Promise.all([db.customer.findUnique({ where: { id: fromCustomerId } }), db.customer.findUnique({ where: { phone } })]);
  if (!from || !to || from.id === to.id) return { ok: false, error: "Unknown account." };
  // The SMS code proves only that they hold the SIM, which is all an SMS sign-in proves. So joining
  // opens no more than an SMS sign-in would: not a locked account, not one whose number may have
  // been recycled (§9), and not one already protected by a passkey or a confirmed email.
  if (to.lockedAt) return { ok: false, error: JOIN_LOCKED };
  if (to.lastActiveAt && Date.now() - to.lastActiveAt.getTime() >= RECYCLED_AFTER_MS) return { ok: false, error: JOIN_IDLE };
  if ((await factorsOf(to)).smsAllowed === false) return { ok: false, error: JOIN_PROTECTED };
  if (!(await isEmptyAccount(from.id, true))) {
    return { ok: false, error: "This number already has its own Deed account with orders or saved details. Sign in with the number instead, or visit a Deed shop with your ID and we'll combine them." };
  }
  const email = from.emailVerifiedAt && from.email ? from.email : null;
  const takeEmail = Boolean(email && !to.emailVerifiedAt);
  const now = new Date();
  await db.$transaction([
    db.customer.update({ where: { id: from.id }, data: { email: null, emailVerifiedAt: null, googleSub: null } }),
    db.session.updateMany({ where: { customerId: from.id, revokedAt: null }, data: { revokedAt: now } }),
    db.customer.update({
      where: { id: to.id },
      data: {
        lastActiveAt: now,
        ...(takeEmail ? { email, emailVerifiedAt: from.emailVerifiedAt } : {}),
        ...(from.googleSub && !to.googleSub ? { googleSub: from.googleSub } : {}),
        ...(!to.firstName && from.firstName ? { firstName: from.firstName, lastName: from.lastName } : {}),
      },
    }),
  ]);
  if (takeEmail) await alertFactorAdded(to, "email_changed", email!, to.email);
  return { ok: true, customerId: to.id };
}
