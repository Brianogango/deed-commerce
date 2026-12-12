import "server-only";

import { cookies } from "next/headers";

import { getSession } from "./auth/session";
import { signValue } from "./auth/tokens";
import { db } from "./db";
import { normaliseKenyanPhone } from "./phone";
import { absoluteUrl } from "./site";

/**
 * Guest checkout: paying by M-Pesa without signing in.
 *
 * The M-Pesa prompt goes to the number the guest typed, so paying proves they
 * hold it, and the collection code and updates go to that same number. The
 * order is kept under the customer with that phone (found, or created with no
 * password and nothing to sign in with), so it's in their account if they
 * ever sign in with the number. Until then the order is reached only from the
 * browser that placed it (a signed cookie) or the signed link in the SMS.
 * A guest never sees anything else of that customer: no saved addresses,
 * devices or other orders. Card and financing need a signed-in phone.
 */

export const GUEST_ORDERS_COOKIE = "deed_guest_orders";
const MAX_REMEMBERED = 10;

/** The signature that opens one guest order. */
export const guestOrderKey = (orderId: string) => signValue(`guest-order:${orderId}`);

/** The order page link sent by SMS to a guest. */
export const guestOrderLink = (number: string, orderId: string) => absoluteUrl(`/orders/${number}?k=${guestOrderKey(orderId)}`);

/** Remembers a guest's order in this browser (an httpOnly cookie of number.key pairs). */
export async function rememberGuestOrder(number: string, orderId: string) {
  const jar = await cookies();
  const kept = (jar.get(GUEST_ORDERS_COOKIE)?.value ?? "").split(",").filter((x) => x && !x.startsWith(`${number}.`));
  const value = [`${number}.${guestOrderKey(orderId)}`, ...kept].slice(0, MAX_REMEMBERED).join(",");
  jar.set(GUEST_ORDERS_COOKIE, value, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 30 * 86_400 });
}

async function rememberedKey(number: string): Promise<string | undefined> {
  const raw = (await cookies()).get(GUEST_ORDERS_COOKIE)?.value ?? "";
  return raw.split(",").find((x) => x.startsWith(`${number}.`))?.slice(number.length + 1);
}

/**
 * Who may act on this order: the signed-in customer who owns it, or a guest
 * holding its key (from this browser's cookie, or `key` from the SMS link).
 * Returns the owning customer's id, or null.
 */
export async function orderAccess(number: string, key?: string | null): Promise<{ customerId: string; guest: boolean } | null> {
  const session = await getSession();
  if (session) {
    const own = await db.order.findFirst({ where: { number, customerId: session.customerId }, select: { customerId: true } });
    if (own) return { customerId: own.customerId, guest: false };
  }
  const k = key || (await rememberedKey(number));
  if (!k) return null;
  const order = await db.order.findUnique({ where: { number }, select: { id: true, customerId: true, guestCheckout: true } });
  if (!order?.guestCheckout || guestOrderKey(order.id) !== k) return null;
  return { customerId: order.customerId, guest: true };
}

/**
 * The customer a guest's order belongs to: the one with this phone, or a new
 * one with the name typed. An existing customer's details are never changed.
 */
export async function guestCustomer(phone: string, name: string, email?: string) {
  const e164 = normaliseKenyanPhone(phone);
  if (!e164) return null;
  const existing = await db.customer.findUnique({ where: { phone: e164 } });
  if (existing) return existing;
  const [firstName, ...rest] = name.trim().split(/\s+/);
  return db.customer.create({ data: { phone: e164, firstName: firstName?.slice(0, 60) || null, lastName: rest.join(" ").slice(0, 80) || null, email: email || null } });
}

/** Guest orders waiting for payment on one number, so nobody can tie up someone else's number. */
export const GUEST_HOLDS_PER_PHONE = 2;
