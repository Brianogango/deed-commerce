"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { hashToken, newToken } from "@/lib/auth/tokens";
import { createRequest, decide, routePreview } from "@/lib/business/requests";
import { can, ROLES } from "@/lib/business/roles";
import { routeSummary, type RouteStep } from "@/lib/business/routing";
import { getBizSession, secondFactorDone } from "@/lib/business/session";
import { db } from "@/lib/db";
import { attachLpo, bookBulkRepair, createRfq, mockApproveCompany } from "@/lib/erp/business";
import { absoluteUrl } from "@/lib/site";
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

export interface ActionState {
  error?: string;
  ok?: string;
}

export async function previewRoute(total: number, costCentre: string) {
  const s = await session();
  if (!s.user.organisation.erpCompanyId || total <= 0) return null;
  const p = await routePreview(s, total, costCentre);
  return { summary: routeSummary(p.route), creditWithin: p.creditWithin, available: p.available, shortfall: p.shortfall, overBudget: p.overBudget, unassigned: p.route.filter((r) => !r.approverId).map((r) => r.position) };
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
  });
  if (!r.ok) return { error: r.error };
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

export async function rfqAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const s = await session();
  const text = String(form.get("text") ?? "").trim();
  if (text.length < 5) return { error: "Describe what you need." };
  if (!s.user.organisation.erpCompanyId) return { error: "Your organisation isn't linked yet." };
  const q = await createRfq(s.user.organisation.erpCompanyId, text);
  revalidatePath("/b/quotations");
  return { ok: `Sent to Deed sales as ${q.number}. The quotation will appear under Quotations.` };
}

export async function attachLpoAction(orderNumber: string, lpo: string): Promise<ActionState> {
  const s = await session();
  const clean = lpo.trim().toUpperCase().slice(0, 40);
  if (clean.length < 3) return { error: "Enter the LPO number." };
  await attachLpo(s.user.organisation.erpCompanyId!, orderNumber, clean);
  await db.purchaseRequest.updateMany({ where: { organisationId: s.user.organisationId, orderNumber }, data: { lpoNumber: clean } });
  revalidatePath("/b/orders");
  return { ok: `${clean} attached to ${orderNumber}.` };
}

export async function bulkRepairAction(serialRefs: string[], note: string): Promise<ActionState> {
  const s = await session();
  if (!serialRefs.length) return { error: "Select the devices to repair." };
  const r = await bookBulkRepair(s.user.organisation.erpCompanyId!, serialRefs.slice(0, 50), note.slice(0, 500));
  return { ok: `Repair request ${r.repairRef} opened for ${serialRefs.length} ${serialRefs.length === 1 ? "device" : "devices"}. We'll call to arrange one collection.` };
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
  // TODO(phase 3 ops): send by email once an email provider is chosen; until then the admin shares the link.
  return { ok: absoluteUrl(`/b/invite/${token}`) };
}

export async function addRuleAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  const s = await adminSession();
  const min = Math.max(0, Math.round(Number(form.get("min") ?? 0)));
  const maxRaw = String(form.get("max") ?? "").trim();
  const max = maxRaw ? Math.round(Number(maxRaw)) : null;
  const steps = String(form.get("steps") ?? "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, 4);
  if (!steps.length) return { error: "Name who approves, e.g. Department head, Finance head." };
  if (max !== null && max <= min) return { error: "The upper amount must be above the lower one." };
  await db.approvalRule.create({ data: { organisationId: s.user.organisationId, minAmount: min, maxAmount: max, offCatalogue: form.get("offCatalogue") === "on", steps } });
  revalidatePath("/b/settings");
  return { ok: "Rule added." };
}

export async function toggleRuleAction(id: string): Promise<void> {
  const s = await adminSession();
  const r = await db.approvalRule.findFirst({ where: { id, organisationId: s.user.organisationId } });
  if (r) await db.approvalRule.update({ where: { id }, data: { active: !r.active } });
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
  await db.businessUser.update({ where: { id: userId }, data: { totpSecretEnc: null, totpEnabledAt: null } });
  await db.businessSession.updateMany({ where: { userId }, data: { revokedAt: new Date() } });
  revalidatePath("/b/settings");
  return { ok: `${u.name} will set up a new authenticator at their next sign-in.` };
}

/** Test sites only: Deed reviews and approves the organisation. */
export async function mockApproveOrgAction(): Promise<void> {
  const s = await session();
  if (s.user.organisation.erpCompanyId) mockApproveCompany(s.user.organisation.erpCompanyId);
  await db.organisation.update({ where: { id: s.user.organisationId }, data: { status: "active" } });
  revalidatePath("/b");
}
