import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { hashToken, newToken } from "../auth/tokens";
import { db } from "../db";
import { refreshOrgStatus } from "./organisation";
import { needsSecondFactor } from "./roles";

export const BIZ_COOKIE = "deed_biz";
const HOURS = 12;

export const getBizSession = cache(async () => {
  const token = (await cookies()).get(BIZ_COOKIE)?.value;
  if (!token) return null;
  const s = await db.businessSession.findUnique({ where: { tokenHash: hashToken(token) }, include: { user: { include: { organisation: true } } } });
  if (!s || s.revokedAt || s.expiresAt.getTime() < Date.now() || !s.user.active) return null;
  // While Deed's review is open, pick up the outcome even if the webhook was missed.
  s.user.organisation = await refreshOrgStatus(s.user.organisation);
  return s;
});

export type BizSession = NonNullable<Awaited<ReturnType<typeof getBizSession>>>;

/** True when this session may act as an approver, finance or admin user (§9). */
export function secondFactorDone(s: BizSession): boolean {
  if (!needsSecondFactor(s.user.roles)) return true;
  return Boolean(s.user.totpEnabledAt && s.mfaVerifiedAt);
}

/** Signed in, and — for approvers, finance and admins — past the second factor. */
export async function requireBiz(next: string, opts: { allowWithoutMfa?: boolean } = {}): Promise<BizSession> {
  const s = await getBizSession();
  if (!s) redirect(`/b/sign-in?next=${encodeURIComponent(next)}`);
  if (!opts.allowWithoutMfa && needsSecondFactor(s.user.roles)) {
    if (!s.user.totpEnabledAt) redirect(`/b/security/setup?next=${encodeURIComponent(next)}`);
    if (!s.mfaVerifiedAt) redirect(`/b/security/verify?next=${encodeURIComponent(next)}`);
  }
  return s;
}

export async function startBizSession(userId: string) {
  const token = newToken();
  await db.businessSession.create({ data: { userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + HOURS * 3_600_000) } });
  (await cookies()).set(BIZ_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: HOURS * 3600 });
}

export async function endBizSession() {
  const jar = await cookies();
  const t = jar.get(BIZ_COOKIE)?.value;
  if (t) await db.businessSession.updateMany({ where: { tokenHash: hashToken(t) }, data: { revokedAt: new Date() } });
  jar.delete(BIZ_COOKIE);
}
