import "server-only";

import { Prisma } from "@prisma/client";

import { db } from "./db";
import { normaliseKenyanPhone } from "./phone";

/** Saved delivery addresses (A3.11). Delivery is Nairobi only for now (§18.3), so the county is fixed. */
export const MAX_ADDRESSES = 5;
export const DELIVERY_COUNTY = "Nairobi";

export interface AddressInput {
  label?: string;
  recipient: string;
  phone: string;
  town: string;
  street: string;
  landmark?: string;
}

export type AddressErrors = Partial<Record<keyof AddressInput, string>>;

/** Checks an address the customer typed; returns it cleaned up, or what to fix (in plain words, §14.4). */
export function checkAddress(raw: Record<keyof AddressInput, string | undefined>): { ok: true; address: AddressInput } | { ok: false; errors: AddressErrors } {
  const clean = (v: string | undefined, max: number) => (v ?? "").trim().replace(/\s+/g, " ").slice(0, max);
  const errors: AddressErrors = {};
  const recipient = clean(raw.recipient, 120);
  const phone = normaliseKenyanPhone(clean(raw.phone, 30));
  const town = clean(raw.town, 80);
  const street = clean(raw.street, 160);
  if (!recipient) errors.recipient = "Who should the rider ask for?";
  if (!phone) errors.phone = "Enter a Kenyan mobile number for the rider.";
  if (!town) errors.town = "Enter the town or estate.";
  if (!street) errors.street = "Enter the street or building.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, address: { label: clean(raw.label, 40) || undefined, recipient, phone: phone!, town, street, landmark: clean(raw.landmark, 160) || undefined } };
}

/** The customer's default address (or their newest), for pre-filling checkout. */
export async function defaultAddress(customerId: string) {
  return db.address.findFirst({ where: { customerId }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] });
}

/**
 * "Download my data" (A3.11, ODPC): everything the store keeps about this
 * customer, as JSON. Sign-in secrets (session token hashes, sign-in codes)
 * are left out. Records the ERP keeps (invoices, warranties) are the ERP's.
 */
export async function exportCustomerData(customerId: string) {
  const where = { customerId };
  const [customer, addresses, sessions, wishlist, orders, returns, reviews, tradeIns, plans, exchanges, support, quotes, financing, uploads, passkeys, phoneChanges] = await Promise.all([
    db.customer.findUnique({ where: { id: customerId } }),
    db.address.findMany({ where }),
    db.session.findMany({ where, select: { createdAt: true, lastSeenAt: true, expiresAt: true, revokedAt: true, userAgent: true } }),
    db.wishlistItem.findMany({ where }),
    db.order.findMany({ where, include: { items: true, payments: true } }),
    db.returnRequest.findMany({ where }),
    db.review.findMany({ where }),
    db.tradeInRequest.findMany({ where }),
    db.savingsPlan.findMany({ where }),
    db.exchangeRequest.findMany({ where }),
    db.supportTicket.findMany({ where }),
    db.quoteRequest.findMany({ where }),
    db.financingApplication.findMany({ where }),
    db.upload.findMany({ where, select: { id: true, createdAt: true } }),
    // The device and dates only; the public key is no use to anyone.
    db.passkey.findMany({ where, select: { label: true, createdAt: true, lastUsedAt: true } }),
    db.phoneChange.findMany({ where, select: { oldPhone: true, newPhone: true, by: true, createdAt: true } }),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    note: "Everything Deed's online store keeps about you. Tax invoices, warranties and repairs are kept in Deed's business system; ask Deed for those.",
    customer,
    addresses,
    signIns: sessions,
    passkeys,
    phoneNumberChanges: phoneChanges,
    savedItems: wishlist,
    orders,
    returns,
    reviews,
    tradeIns,
    lipaPolePolePlans: plans,
    exchanges,
    supportRequests: support,
    quoteRequests: quotes,
    payLaterApplications: financing,
    photos: uploads,
  };
}

/**
 * "Delete account" (A3.11). The account can no longer be signed into and its
 * personal details go: name, email, KRA PIN, company, addresses, saved items,
 * carts, preferences, and every sign-in. Orders, payments and returns stay,
 * without the name, because tax law requires the records (KRA keeps 5 years)
 * and because warranties follow the serial and receipt (§8, §9). Reviews stay
 * published as "A Deed customer".
 */
export async function deleteCustomer(customerId: string) {
  const now = new Date();
  await db.$transaction([
    db.address.deleteMany({ where: { customerId } }),
    db.wishlistItem.deleteMany({ where: { customerId } }),
    db.cart.deleteMany({ where: { customerId } }),
    db.session.updateMany({ where: { customerId, revokedAt: null }, data: { revokedAt: now } }),
    db.review.updateMany({ where: { customerId }, data: { displayName: "A Deed customer" } }),
    // Every way in goes: passkeys, alert links and the record of past numbers.
    db.passkey.deleteMany({ where: { customerId } }),
    db.securityLink.deleteMany({ where: { customerId } }),
    db.phoneChange.deleteMany({ where: { customerId } }),
    db.customer.update({
      where: { id: customerId },
      data: {
        // The phone is the sign-in, and unique: freeing it lets the number start afresh.
        phone: `deleted:${customerId}`,
        email: null,
        firstName: null,
        lastName: null,
        kraPin: null,
        companyName: null,
        marketingConsent: false,
        marketingConsentAt: null,
        messagePrefs: Prisma.DbNull,
        verifiedAt: null,
        emailVerifiedAt: null,
        erpAgentId: null,
        lockedAt: null,
      },
    }),
  ]);
}
