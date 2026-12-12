import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";

import type { Customer } from "@prisma/client";

import { db } from "../db";
import { hashToken, newToken } from "./tokens";

export const SESSION_COOKIE = "deed_session";
export const DEVICE_COOKIE = "deed_device";
const SESSION_DAYS = 30;
/** §9: a number with 6 or more months without activity may have been recycled by Safaricom. */
export const RECYCLED_AFTER_MS = 183 * 86_400_000;

const secure = () => process.env.NODE_ENV === "production";

export const getSession = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({ where: { tokenHash: hashToken(token) }, include: { customer: true } });
  if (!session || session.revokedAt || session.expiresAt.getTime() < Date.now()) return null;
  // Touch at most every 10 minutes.
  if (Date.now() - session.lastSeenAt.getTime() > 10 * 60_000) {
    await db.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
    await db.customer.update({ where: { id: session.customerId }, data: { lastActiveAt: new Date() } });
  }
  return session;
});

/**
 * What a session may see of the account's history: everything once past the recycled-number
 * check (§9), otherwise only what was made since this session signed in. A reassigned number
 * must not see, cancel or be paid for the previous owner's plans, trade-ins or applications.
 */
export function sinceSignIn(session: { fullAccess: boolean; createdAt: Date }): { createdAt?: { gte: Date } } {
  return session.fullAccess ? {} : { createdAt: { gte: session.createdAt } };
}

export async function requireSession(next: string) {
  const s = await getSession();
  if (!s) {
    const { redirect } = await import("next/navigation");
    redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  }
  return s!;
}

export type SignInMethod = "sms" | "passkey" | "email" | "google" | "staff";

export async function startSession(customerId: string, fullAccess: boolean, meta: { ip: string | null; userAgent: string | null }, method: SignInMethod = "sms") {
  const jar = await cookies();
  const token = newToken();
  let deviceId = jar.get(DEVICE_COOKIE)?.value;
  if (!deviceId) {
    deviceId = newToken();
    jar.set(DEVICE_COOKIE, deviceId, { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", maxAge: 5 * 365 * 86_400 });
  }
  await db.session.create({
    data: {
      customerId,
      tokenHash: hashToken(token),
      deviceId,
      fullAccess,
      method,
      // Signing in is proof it's you, for the next few minutes.
      reauthAt: new Date(),
      ip: meta.ip,
      userAgent: meta.userAgent?.slice(0, 300) ?? null,
      expiresAt: new Date(Date.now() + SESSION_DAYS * 86_400_000),
    },
  });
  jar.set(SESSION_COOKIE, token, { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 86_400 });
  const customer = await db.customer.findUnique({ where: { id: customerId } });
  if (customer) {
    const { alertIfNewDevice } = await import("./security");
    await alertIfNewDevice(customer, deviceId, meta.userAgent).catch((e) => console.warn(`[security] new-device check failed: ${(e as Error).message}`));
  }
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.updateMany({ where: { tokenHash: hashToken(token) }, data: { revokedAt: new Date() } });
  jar.delete(SESSION_COOKIE);
}

/** A customer who signed up by email or Google may have no phone yet; some services need one. */
export type PhoneCustomer = Customer & { phone: string };

export function hasPhone<C extends { phone: string | null }>(c: C): c is C & { phone: string } {
  return Boolean(c.phone);
}

/**
 * Signed in, with a verified phone on the account. Without one, the customer is sent to add a
 * number (by SMS code) and brought back to `next`.
 */
export async function requirePhoneSession(next: string) {
  const s = await requireSession(next);
  if (!hasPhone(s.customer)) {
    const { redirect } = await import("next/navigation");
    redirect(`/account/security/phone?next=${encodeURIComponent(next)}`);
  }
  return s as typeof s & { customer: PhoneCustomer };
}
