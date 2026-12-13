import "server-only";

import { db } from "../db";
import { normaliseEmail } from "../email";
import { sendSms } from "../sms";
import { site } from "../site";

/**
 * The way back in when someone's authenticator app stops working (lost or new
 * phone, app deleted) and their backup codes are gone. Clearing it takes the
 * backup codes and every signed-in session with it; the next sign-in asks for
 * the password, then sets up a new authenticator (/b/security/setup).
 *
 * Two people can do it, each after checking it's really them: an administrator
 * of the company (Users and rules) for a colleague, or Deed from the ERP
 * (Business accounts) for anyone, including the company's only administrator.
 */
export async function clearAuthenticator(userId: string): Promise<void> {
  await db.businessUser.update({ where: { id: userId }, data: { totpSecretEnc: null, totpEnabledAt: null, backupCodes: [], backupCodesAt: null } });
  await db.businessSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

export type DeedResetOutcome = "reset" | "no_company" | "no_user";

/**
 * Deed reset this person's authenticator from the ERP (business.user_mfa_reset).
 * The ERP names them by the email on their contact; only a user of that same
 * company is touched. They get an SMS, so a reset they didn't ask for is noticed.
 */
export async function applyDeedAuthenticatorReset(erpCompanyId: string, rawEmail: string): Promise<DeedResetOutcome> {
  const org = await db.organisation.findUnique({ where: { erpCompanyId }, select: { id: true } });
  if (!org) return "no_company";
  const email = normaliseEmail(rawEmail);
  if (!email) return "no_user";
  const user = await db.businessUser.findFirst({
    where: { organisationId: org.id, email: { equals: email, mode: "insensitive" } },
    select: { id: true, phone: true },
  });
  if (!user) return "no_user";
  await clearAuthenticator(user.id);
  if (user.phone) {
    const text = `Deed Business: Deed reset your authenticator. Sign in with your password to set up a new one. Didn't ask for this? Call ${site.phoneDisplay}.`;
    await sendSms(user.phone, text).catch((e) => console.warn(`[business] reset SMS failed: ${(e as Error).message}`));
  }
  return "reset";
}
