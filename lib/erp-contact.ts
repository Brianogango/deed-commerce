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
  const c = await db.customer.findUnique({ where: { id: customerId }, select: { id: true, firstName: true, lastName: true, phone: true, email: true, emailVerifiedAt: true, erpContactId: true } });
  if (!c) return false;
  const name = fullName(c);
  // Only a confirmed email is sent: a typed one must not attach this account to someone else's contact.
  const email = c.emailVerifiedAt && c.email ? c.email : null;
  if (name.length < 2 || (!c.phone && !email)) return false;
  const clientId = await erpUpsertCustomer({ name, phone: c.phone, email, clientId: c.erpContactId });
  if (!clientId) return false;
  if (clientId !== c.erpContactId) await db.customer.update({ where: { id: c.id }, data: { erpContactId: clientId } });
  return true;
}

/** After the response is sent, so the customer isn't kept waiting on the ERP. */
export function syncErpContactLater(customerId: string): void {
  if (isMockMode()) return;
  const run = () => syncErpContact(customerId).then(() => undefined, (e: Error) => console.warn(`[accounts] ERP contact sync failed: ${e.message}`));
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
    where: { erpContactId: null, firstName: { not: null }, OR: [{ phone: { not: null } }, { emailVerifiedAt: { not: null } }] },
    orderBy: { createdAt: "desc" },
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
