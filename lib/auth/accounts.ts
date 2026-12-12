import "server-only";

import { db } from "../db";

/**
 * The account for a proven email address (a code we sent was entered, or Google says it's
 * verified). A Google account is found by its id first, so a changed Gmail address still finds it;
 * then a confirmed email; otherwise a new account is opened with no phone. An email someone only
 * typed (never confirmed) is not proof of anything, so it never opens another person's account.
 */
export async function accountForVerifiedEmail(email: string, opts: { googleSub?: string; firstName?: string | null; lastName?: string | null } = {}): Promise<{ id: string; created: boolean }> {
  const now = new Date();
  if (opts.googleSub) {
    const byGoogle = await db.customer.findUnique({ where: { googleSub: opts.googleSub }, select: { id: true } });
    if (byGoogle) return { id: byGoogle.id, created: false };
  }
  const owner = await db.customer.findFirst({ where: { email, emailVerifiedAt: { not: null } }, orderBy: { createdAt: "asc" }, select: { id: true, googleSub: true } });
  if (owner) {
    if (opts.googleSub && !owner.googleSub) await db.customer.update({ where: { id: owner.id }, data: { googleSub: opts.googleSub } });
    return { id: owner.id, created: false };
  }
  const created = await db.customer.create({
    data: { email, emailVerifiedAt: now, googleSub: opts.googleSub ?? null, firstName: opts.firstName ?? null, lastName: opts.lastName ?? null, lastActiveAt: now },
    select: { id: true },
  });
  return { id: created.id, created: true };
}

/** After a passkey, email or Google sign-in: the same steps as after an SMS code. Returns where to go next. */
export async function finishStrongSignIn(customerId: string, method: "passkey" | "email" | "google", next: string): Promise<string> {
  const { mergeGuestCart } = await import("../cart");
  const { resendPhoneChanges, unlockOnStrongSignIn } = await import("./security");
  const { requestMeta } = await import("./request");
  const { startSession } = await import("./session");
  const customer = await db.customer.update({ where: { id: customerId }, data: { lastActiveAt: new Date() } });
  await unlockOnStrongSignIn(customer);
  // A passkey, a confirmed email or Google is proof it's the owner, so a long gap doesn't hide history.
  await startSession(customer.id, true, await requestMeta(), method);
  await mergeGuestCart(customer.id);
  await resendPhoneChanges(customer.id).catch(() => false);
  // Google gives the name at once; anyone else the ERP missed earlier is sent again here.
  if (customer.firstName && !customer.erpContactId) (await import("../erp-contact")).syncErpContactLater(customer.id);
  return customer.firstName ? next : `/sign-in/welcome?next=${encodeURIComponent(next)}`;
}
