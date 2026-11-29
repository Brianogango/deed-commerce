"use server";

import { redirect } from "next/navigation";

import { hashToken } from "@/lib/auth/tokens";
import { safeNext } from "@/lib/auth/request";
import { decryptSecret, encryptSecret, hashPassword, passwordProblem, verifyPassword, verifyTotp } from "@/lib/business/crypto";
import { DEFAULT_RULES } from "@/lib/business/routing";
import { needsSecondFactor } from "@/lib/business/roles";
import { endBizSession, getBizSession, startBizSession } from "@/lib/business/session";
import { db } from "@/lib/db";
import { registerCompany } from "@/lib/erp/business";
import { normaliseKenyanPhone } from "@/lib/phone";

export interface FormState {
  error?: string;
  values?: Record<string, string>;
}

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60_000;
const KRA = /^[AP]\d{9}[A-Z]$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FREE_MAIL = /@(gmail|yahoo|hotmail|outlook|live|icloud|aol)\./i;

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const afterSignIn = (roles: string[], next: string) => (needsSecondFactor(roles) ? `/b/security/verify?next=${encodeURIComponent(next)}` : next);

/** Register an organisation (A1.14): creates or links the ERP client company and makes the applicant Organisation Admin. */
export async function registerOrganisation(_prev: FormState, form: FormData): Promise<FormState> {
  const v = {
    name: str(form, "name", 160),
    kraPin: str(form, "kraPin", 20).toUpperCase(),
    registrationNumber: str(form, "registrationNumber", 40),
    person: str(form, "person", 120),
    title: str(form, "title", 60) || "Managing Director",
    email: str(form, "email").toLowerCase(),
    phone: str(form, "phone", 30),
  };
  const password = String(form.get("password") ?? "");
  if (v.name.length < 2) return { error: "Enter the organisation's legal name.", values: v };
  if (!KRA.test(v.kraPin)) return { error: "A company KRA PIN looks like P051234567X.", values: v };
  if (v.person.length < 2) return { error: "Enter your name.", values: v };
  if (!EMAIL.test(v.email)) return { error: "Enter your work email.", values: v };
  if (FREE_MAIL.test(v.email)) return { error: "Use your work email, not a personal one.", values: v };
  const phone = normaliseKenyanPhone(v.phone);
  if (!phone) return { error: "Enter a Kenyan mobile number.", values: v };
  const pw = passwordProblem(password);
  if (pw) return { error: pw, values: v };
  if (await db.businessUser.findUnique({ where: { email: v.email } })) return { error: "That email already has a business account. Sign in instead.", values: v };

  let companyId: string | undefined;
  try {
    companyId = (await registerCompany({ name: v.name, kraPin: v.kraPin, registrationNumber: v.registrationNumber || undefined, contactEmail: v.email, contactPhone: phone })).companyId;
  } catch {
    return { error: "We can't reach our system right now. Try again shortly.", values: v };
  }
  const org = await db.organisation.create({
    data: {
      name: v.name,
      kraPin: v.kraPin,
      registrationNumber: v.registrationNumber || null,
      erpCompanyId: companyId,
      rules: { create: DEFAULT_RULES.map((r) => ({ ...r })) },
      users: { create: { email: v.email, name: v.person, phone, title: v.title, roles: ["admin", "approver", "finance", "requester"], passwordHash: hashPassword(password) } },
    },
    include: { users: true },
  });
  await startBizSession(org.users[0]!.id);
  redirect("/b/security/setup?next=/b");
}

export async function signInBusiness(_prev: FormState, form: FormData): Promise<FormState> {
  const email = str(form, "email").toLowerCase();
  const password = String(form.get("password") ?? "");
  const next = safeNext(form.get("next"), "/b");
  const user = await db.businessUser.findUnique({ where: { email } });
  const generic = { error: "That email and password don't match.", values: { email } };
  if (!user || !user.active) {
    hashPassword("timing-equaliser");
    return generic;
  }
  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) return { error: "Too many tries. This account is locked for 15 minutes.", values: { email } };
  if (!verifyPassword(password, user.passwordHash)) {
    const fails = user.failedLogins + 1;
    await db.businessUser.update({ where: { id: user.id }, data: { failedLogins: fails >= MAX_FAILS ? 0 : fails, lockedUntil: fails >= MAX_FAILS ? new Date(Date.now() + LOCK_MS) : null } });
    return generic;
  }
  await db.businessUser.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
  await startBizSession(user.id);
  if (!needsSecondFactor(user.roles)) redirect(next);
  redirect(user.totpEnabledAt ? afterSignIn(user.roles, next) : `/b/security/setup?next=${encodeURIComponent(next)}`);
}

export async function confirmTotpSetup(_prev: FormState, form: FormData): Promise<FormState> {
  const s = await getBizSession();
  const next = safeNext(form.get("next"), "/b");
  if (!s) redirect("/b/sign-in");
  const secret = String(form.get("secret") ?? "");
  const code = str(form, "code", 6).replace(/\D/g, "");
  // The secret was shown to this user; entering a valid code proves their app holds it.
  if (!/^[A-Z2-7]{32}$/.test(secret) || !verifyTotp(secret, code)) {
    return { error: "That code didn't match. Check the time on your phone and enter the newest code.", values: { secret } };
  }
  await db.businessUser.update({ where: { id: s.user.id }, data: { totpSecretEnc: encryptSecret(secret), totpEnabledAt: new Date() } });
  await db.businessSession.update({ where: { id: s.id }, data: { mfaVerifiedAt: new Date() } });
  redirect(next);
}

export async function verifySecondFactor(_prev: FormState, form: FormData): Promise<FormState> {
  const s = await getBizSession();
  const next = safeNext(form.get("next"), "/b");
  if (!s) redirect("/b/sign-in");
  if (!s.user.totpSecretEnc) redirect(`/b/security/setup?next=${encodeURIComponent(next)}`);
  const code = str(form, "code", 6).replace(/\D/g, "");
  if (!verifyTotp(decryptSecret(s.user.totpSecretEnc), code)) return { error: "That code didn't match. Enter the newest code from your authenticator app." };
  await db.businessSession.update({ where: { id: s.id }, data: { mfaVerifiedAt: new Date() } });
  redirect(next);
}

export async function acceptInvite(_prev: FormState, form: FormData): Promise<FormState> {
  const token = str(form, "token", 100);
  const name = str(form, "name", 120);
  const password = String(form.get("password") ?? "");
  const invite = await db.businessInvite.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!invite || invite.acceptedAt || invite.expiresAt.getTime() < Date.now()) return { error: "This invite has expired. Ask your administrator for a new one." };
  if (name.length < 2) return { error: "Enter your name." };
  const pw = passwordProblem(password);
  if (pw) return { error: pw };
  if (await db.businessUser.findUnique({ where: { email: invite.email } })) return { error: "That email already has an account. Sign in instead." };
  const user = await db.businessUser.create({
    data: { organisationId: invite.organisationId, email: invite.email, name, roles: invite.roles, title: invite.title, department: invite.department, passwordHash: hashPassword(password) },
  });
  await db.businessInvite.update({ where: { id: invite.id }, data: { acceptedAt: new Date() } });
  await startBizSession(user.id);
  redirect(needsSecondFactor(user.roles) ? "/b/security/setup?next=/b" : "/b");
}

export async function signOutBusiness(): Promise<void> {
  await endBizSession();
  redirect("/b/sign-in");
}
