import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { hashToken, newToken } from "../auth/tokens";
import { db } from "../db";
import { HARD_HOURS, atHardLimit, idleDeadline, worthSaving } from "./idle";
import { refreshOrgStatus } from "./organisation";
import { needsSecondFactor } from "./roles";

export const BIZ_COOKIE = "deed_biz";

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

/**
 * A new session. `expiresAt` is the idle deadline (lib/business/idle.ts): 30 minutes from now, moved
 * forward by touchBizSession while the person is active, never past 12 hours from sign-in. The cookie
 * lasts the full 12 hours; it is the server's deadline that signs people out.
 */
export async function startBizSession(userId: string) {
  const token = newToken();
  const now = new Date();
  await db.businessSession.create({ data: { userId, tokenHash: hashToken(token), expiresAt: idleDeadline(now, now.getTime()) } });
  (await cookies()).set(BIZ_COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: HARD_HOURS * 3600 });
}

export type BizIdleStatus = { signedIn: false } | { signedIn: true; secondsLeft: number; hardLimit: boolean };

/**
 * How long this browser's session has left, and, with `active`, a note from the browser that the
 * person is using the site, which moves the idle deadline forward. Reading alone never extends:
 * the header's own checks and other background requests must not keep an empty chair signed in.
 */
export async function bizIdleStatus(active: boolean): Promise<BizIdleStatus> {
  const token = (await cookies()).get(BIZ_COOKIE)?.value;
  if (!token) return { signedIn: false };
  const s = await db.businessSession.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, createdAt: true, expiresAt: true, revokedAt: true, user: { select: { active: true } } },
  });
  const now = Date.now();
  if (!s || s.revokedAt || s.expiresAt.getTime() < now || !s.user.active) return { signedIn: false };
  let deadline = s.expiresAt;
  if (active) {
    const next = idleDeadline(s.createdAt, now);
    if (worthSaving(deadline, next)) {
      // Only a session that is still alive is extended: one that ran out a moment ago stays ended.
      const moved = await db.businessSession.updateMany({ where: { id: s.id, revokedAt: null, expiresAt: { gte: new Date(now) } }, data: { expiresAt: next } });
      if (moved.count) deadline = next;
    }
  }
  return { signedIn: true, secondsLeft: Math.max(0, Math.floor((deadline.getTime() - now) / 1000)), hardLimit: atHardLimit(s.createdAt, deadline) };
}

export async function endBizSession() {
  const jar = await cookies();
  const t = jar.get(BIZ_COOKIE)?.value;
  if (t) await db.businessSession.updateMany({ where: { tokenHash: hashToken(t) }, data: { revokedAt: new Date() } });
  jar.delete(BIZ_COOKIE);
}
