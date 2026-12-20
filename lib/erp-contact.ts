import "server-only";

import { after } from "next/server";

import { db } from "./db";
import { erpUpsertCustomer } from "./erp/accounts";
import { isMockMode } from "./erp/client";
import { fullName } from "./format";

/**
 * Store accounts are in the ERP's Contacts from sign-up, not only from a first order.
 * Sent once the name is known (the welcome step, or straight away with Google), again when
 * a phone is added, and by the daily job for any account the ERP didn't answer for.
 * Sign-up never waits on the ERP or fails because of it.
 */
export async function syncErpContact(customerId: string): Promise<boolean> {
  if (isMockMode()) return false;
  const c = await db.customer.findUnique({ where: { id: customerId }, select: { erpSyncVersion: true, id: true, firstName: true, lastName: true, phone: true, email: true, emailVerifiedAt: true, erpContactId: true } });
  if (!c) return false;
  const name = fullName(c);
  // Only a confirmed email is sent: a typed one must not attach this account to someone else's contact.
  const email = c.emailVerifiedAt && c.email ? c.email : null;
  if (name.length < 2 || (!c.phone && !email)) return false;
  const at = new Date();
  const claim = await db.customer.updateMany({
    where: { id: c.id, erpSyncVersion: c.erpSyncVersion, erpContactId: c.erpContactId,
      OR: [{ erpSyncState: { not: "sending" } }, { erpSyncAt: { lt: new Date(at.getTime() - 120000) } }] },
    data: { erpSyncState: "sending", erpSyncAt: at },
  });
  if (!claim.count) return false;
  let outcome = "unavailable";
  const clientId = await erpUpsertCustomer({ name, phone: c.phone, email, clientId: c.erpContactId }, value => { outcome = value; });
  const conflict = !!(clientId && c.erpContactId && c.erpContactId !== clientId);
  if (clientId) outcome = conflict ? "identity-conflict" : "synced";
  const ok = outcome === "synced";
  if (!ok) console.warn(JSON.stringify({ event: "erp.contact.failure", outcome }));
  return db.$transaction(async tx => {
    const lease = { id: c.id, erpSyncState: "sending", erpSyncAt: at, erpContactId: c.erpContactId };
    const data = ok ? { erpContactId: clientId } : {};
    const updated = await tx.customer.updateMany({
      where: { ...lease, erpSyncVersion: c.erpSyncVersion },
      data: { ...data, erpSyncState: ok ? "synced" : conflict ? "review" : "failed" },
    });
    if (!updated.count) {
      // Keep the assigned ID but queue the newer profile.
      await tx.customer.updateMany({ where: lease, data: { ...data, erpSyncState: "pending" } });
      return false;
    }
    await tx.erpContactEvent.create({ data: { customerId, outcome } });
    return ok;
  });
}

/** After the response is sent, so the customer isn't kept waiting on the ERP. */
export function syncErpContactLater(customerId: string): void {
  if (isMockMode()) return;
  const run = () => syncErpContact(customerId).then(() => undefined, () => console.warn("[accounts] ERP sync interrupted"));
  try {
    after(run);
  } catch {
    // Outside a request (a job or a test): just run it.
    void run();
  }
}

/** Daily job: accounts with a name that the ERP hasn't answered for yet. */
export async function syncMissingErpContacts(limit = 100): Promise<number> {
  if (isMockMode()) return 0;
  const waiting = await db.customer.findMany({
    where: { AND: [{ OR: [{ erpSyncState: { in: ["pending", "failed"] } }, { erpSyncState: "sending", erpSyncAt: { lt: new Date(Date.now() - 120000) } }] }], firstName: { not: null }, OR: [{ phone: { not: null } }, { emailVerifiedAt: { not: null } }] },
    orderBy: { erpSyncAt: { sort: "asc", nulls: "first" } },
    take: limit,
    select: { id: true },
  });
  let done = 0;
  let failedInARow = 0;
  for (const c of waiting) {
    if (await syncErpContact(c.id).catch(() => false)) {
      done += 1;
      failedInARow = 0;
    } else if (++failedInARow >= 3) break; // The ERP is down: stop, and try again tomorrow.
  }
  return done;
}
