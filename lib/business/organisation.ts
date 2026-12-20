import "server-only";

import { db } from "../db";
import { getCompany, resubmitCompany, type CompanyStatus } from "../erp/business";
import { sendSms } from "../sms";
import { site } from "../site";

/**
 * Deed reviews every organisation in the ERP (A1.14). The ERP tells the store
 * with a company.status_changed webhook; a portal visit also re-reads the status
 * while the review is open, in case a webhook was missed.
 */

const RECHECK_MS = 2 * 60_000;

type OrgLike = { id: string; name: string; status: string; declineReason: string | null; erpCompanyId: string | null; statusCheckedAt: Date | null };

/** Applies Deed's review outcome. Administrators hear by SMS when it changes. Returns false for an unknown company. */
export async function applyCompanyStatus(erpCompanyId: string, status: CompanyStatus, reason?: string | null): Promise<boolean> {
  const org = await db.organisation.findUnique({ where: { erpCompanyId } });
  if (!org) return false;
  await db.organisation.update({
    where: { id: org.id },
    data: { status, declineReason: status === "declined" ? (reason ?? "").trim().slice(0, 300) || null : null, statusCheckedAt: new Date() },
  });
  if (org.status !== status && status !== "pending_review") await notifyAdmins(org.id, org.name, status);
  return true;
}

async function notifyAdmins(organisationId: string, name: string, status: "active" | "declined") {
  const admins = await db.businessUser.findMany({ where: { organisationId, active: true, roles: { has: "admin" }, phone: { not: null } }, select: { phone: true } });
  const text =
    status === "active"
      ? `Deed Business: ${name} is approved. You can now raise purchase requests at business.deed.africa.`
      : `Deed Business: we couldn't approve ${name}'s registration. Sign in at business.deed.africa to see why, or call us on ${site.phoneDisplay}.`;
  for (const a of admins) {
    // A failed SMS shouldn't undo the review; the portal shows the outcome either way.
    await sendSms(a.phone!, text).catch((e) => console.warn(`[business] review SMS failed: ${(e as Error).message}`));
  }
}

/** While the review is open, re-read the status from the ERP (at most every two minutes). */
export async function refreshOrgStatus<T extends OrgLike>(org: T): Promise<T> {
  if (org.status === "active" || !org.erpCompanyId) return org;
  if (org.statusCheckedAt && Date.now() - org.statusCheckedAt.getTime() < RECHECK_MS) return org;
  try {
    const c = await getCompany(org.erpCompanyId);
    if (c.companyId !== org.erpCompanyId || !["active", "pending_review", "declined"].includes(c.status)) return org;
    await applyCompanyStatus(org.erpCompanyId, c.status, c.declineReason);
    return { ...org, status: c.status, declineReason: c.status === "declined" ? (c.declineReason ?? null) : null, statusCheckedAt: new Date() };
  } catch {
    // ERP unreachable: show what we last knew.
    return org;
  }
}

const KRA = /^[AP]\d{9}[A-Z]$/i;

/** After a decline: correct the company details and send them back to Deed for review. */
export async function resubmitOrganisation(organisationId: string, input: { name: string; kraPin: string; registrationNumber: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const org = await db.organisation.findUnique({ where: { id: organisationId } });
  if (!org || org.status !== "declined" || !org.erpCompanyId) return { ok: false, error: "There's nothing to send again." };
  const name = input.name.trim().slice(0, 160);
  const kraPin = input.kraPin.trim().toUpperCase().slice(0, 20);
  const registrationNumber = input.registrationNumber.trim().slice(0, 40);
  if (name.length < 2) return { ok: false, error: "Enter the organisation's legal name." };
  if (!KRA.test(kraPin)) return { ok: false, error: "A company KRA PIN looks like P051234567X." };
  if (await db.organisation.findFirst({ where: { kraPin, status: { not: "declined" }, id: { not: org.id } } })) return { ok: false, error: "That KRA PIN is already registered on Deed Business." };
  try {
    await resubmitCompany(org.erpCompanyId, { name, kraPin, registrationNumber: registrationNumber || undefined });
  } catch {
    return { ok: false, error: "We can't reach our system right now. Try again shortly." };
  }
  await db.organisation.update({ where: { id: org.id }, data: { name, kraPin, registrationNumber: registrationNumber || null, status: "pending_review", declineReason: null, statusCheckedAt: new Date() } });
  return { ok: true };
}
