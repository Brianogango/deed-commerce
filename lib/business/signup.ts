import "server-only";

import type { Prisma } from "@prisma/client";

import { requestCode, verifyCode } from "../auth/otp";
import { hashToken, newToken } from "../auth/tokens";
import { db } from "../db";
import { AlreadyRegisteredError, KraPinRefusedError, registerCompany } from "../erp/business";
import { normaliseKenyanPhone } from "../phone";
import { hashPassword, passwordProblem } from "./crypto";
import { DEFAULT_RULES } from "./routing";
import { PHONE_TAKEN, phoneTaken } from "./phone-owner";

/**
 * Registering an organisation (A1.14) takes two steps: the details, then the SMS
 * code sent to the applicant's phone. Nothing is created in the ERP or the store
 * until the code matches, so a typo'd number can't leave a half-made account.
 */

const KRA = /^[AP]\d{9}[A-Z]$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FREE_MAIL = /@(gmail|yahoo|hotmail|outlook|live|icloud|aol)\./i;
const SIGNUP_TTL_MS = 30 * 60_000;

export interface SignupDetails {
  name: string;
  kraPin: string;
  registrationNumber: string;
  address: string;
  person: string;
  title: string;
  email: string;
  phone: string;
  /** Set once the SMS code matched, so a retry after an ERP outage doesn't need a new code. */
  confirmed?: boolean;
}

export type StartResult = { ok: true; token: string; phone: string } | { ok: false; error: string };

/** Message when the company already has an account: the person should be invited, not start a second one. */
export const KRA_REFUSED = {
  kra_pin_not_found: "KRA doesn't recognise that PIN. Check it against the company's KRA PIN certificate.",
  kra_pin_inactive: "KRA lists that PIN as inactive. Sort it out with KRA, or call Deed.",
} as const;

export const ALREADY_REGISTERED = "Your organisation is already registered on Deed Business. Ask its administrator to invite you from Users and rules. If you don't know who that is, call Deed.";

async function problem(v: SignupDetails, phone: string | null): Promise<string | null> {
  if (v.name.length < 2) return "Enter the organisation's legal name.";
  if (!KRA.test(v.kraPin)) return "A company KRA PIN looks like P051234567X.";
  if (v.person.length < 2) return "Enter your name.";
  if (!EMAIL.test(v.email)) return "Enter your work email.";
  if (FREE_MAIL.test(v.email)) return "Use your work email, not a personal one.";
  if (!phone) return "Enter a Kenyan mobile number.";
  if (await db.businessUser.findUnique({ where: { email: v.email } })) return "That email already has a business account. Sign in instead.";
  // One account per company: a declined registration may apply again.
  if (await db.organisation.findFirst({ where: { kraPin: v.kraPin, status: { not: "declined" } } })) return ALREADY_REGISTERED;
  if (await phoneTaken(phone)) return PHONE_TAKEN;
  return null;
}

export async function startSignup(raw: SignupDetails, password: string, ip: string | null): Promise<StartResult> {
  const v = { ...raw, confirmed: false, kraPin: raw.kraPin.toUpperCase(), email: raw.email.toLowerCase() };
  const phone = normaliseKenyanPhone(v.phone);
  const p = (await problem(v, phone)) ?? passwordProblem(password);
  if (p) return { ok: false, error: p };
  const sent = await requestCode(phone!, ip, "BUSINESS_SIGN_UP");
  if (!sent.ok) return { ok: false, error: "We've sent several codes to that phone. Wait a few minutes and try again." };
  const token = newToken();
  await db.businessSignup.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await db.businessSignup.create({
    data: { tokenHash: hashToken(token), details: { ...v, phone: phone! } as unknown as Prisma.InputJsonValue, passwordHash: hashPassword(password), expiresAt: new Date(Date.now() + SIGNUP_TTL_MS) },
  });
  return { ok: true, token, phone: phone! };
}

export async function pendingSignup(token: string | undefined) {
  if (!token) return null;
  const row = await db.businessSignup.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!row || row.expiresAt.getTime() < Date.now()) return null;
  return { ...row, details: row.details as unknown as SignupDetails };
}

export async function resendSignupCode(token: string | undefined, ip: string | null): Promise<boolean> {
  const s = await pendingSignup(token);
  if (!s) return false;
  return (await requestCode(s.details.phone, ip, "BUSINESS_SIGN_UP")).ok;
}

export type FinishResult = { ok: true; userId: string; organisationId: string } | { ok: false; error: string; restart?: boolean };

/** The code matched: create (or link) the ERP client company, then the organisation with its administrator. */
export async function finishSignup(token: string | undefined, code: string): Promise<FinishResult> {
  const s = await pendingSignup(token);
  if (!s) return { ok: false, error: "This registration has expired. Fill in the details again.", restart: true };
  const v = s.details;
  if (!v.confirmed) {
    const check = await verifyCode(v.phone, code.replace(/\D/g, "").slice(0, 6), "BUSINESS_SIGN_UP");
    if (!check.ok) {
      if (check.reason === "wrong") return { ok: false, error: `That code didn't match. ${check.triesLeft} ${check.triesLeft === 1 ? "try" : "tries"} left.` };
      return { ok: false, error: check.reason === "locked" ? "Too many wrong codes. Send a new code." : "That code has expired. Send a new code." };
    }
    await db.businessSignup.update({ where: { id: s.id }, data: { details: { ...v, confirmed: true } as unknown as Prisma.InputJsonValue } });
  }
  // Someone may have registered the same company or email while this code was on its way.
  const p = await problem(v, v.phone);
  if (p) {
    await db.businessSignup.delete({ where: { id: s.id } });
    return { ok: false, error: p, restart: true };
  }
  let companyId: string;
  try {
    companyId = (
      await registerCompany({
        name: v.name,
        kraPin: v.kraPin,
        registrationNumber: v.registrationNumber || undefined,
        address: v.address || undefined,
        contactName: v.person,
        contactTitle: v.title,
        contactEmail: v.email,
        contactPhone: v.phone,
      })
    ).companyId;
  } catch (e) {
    if (e instanceof AlreadyRegisteredError) {
      await db.businessSignup.delete({ where: { id: s.id } });
      return { ok: false, error: ALREADY_REGISTERED, restart: true };
    }
    if (e instanceof KraPinRefusedError) {
      await db.businessSignup.delete({ where: { id: s.id } });
      return { ok: false, error: KRA_REFUSED[e.reason], restart: true };
    }
    return { ok: false, error: "We can't reach our system right now. Your phone is confirmed; try again shortly." };
  }
  const org = await db.organisation.create({
    data: {
      name: v.name,
      kraPin: v.kraPin,
      registrationNumber: v.registrationNumber || null,
      address: v.address || null,
      erpCompanyId: companyId,
      rules: { create: DEFAULT_RULES.map((r) => ({ ...r })) },
      users: { create: { email: v.email, name: v.person, phone: v.phone, title: v.title, roles: ["admin", "approver", "finance", "requester"], passwordHash: s.passwordHash } },
    },
    include: { users: true },
  });
  await db.businessSignup.delete({ where: { id: s.id } });
  return { ok: true, userId: org.users[0]!.id, organisationId: org.id };
}
