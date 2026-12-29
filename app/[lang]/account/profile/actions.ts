"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { type AddressErrors, checkAddress, DELIVERY_COUNTY, deleteCustomer, MAX_ADDRESSES } from "@/lib/account-data";
import { endSession, getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { localize, translateErrors, actionLang } from "@/lib/i18n/messages";

export interface AddressState {
  errors?: AddressErrors;
  /** What was typed, handed back when something needs fixing so the form keeps it (a form clears itself after every send). */
  values?: Record<"label" | "recipient" | "phone" | "town" | "street" | "landmark", string>;
  error?: string;
  saved?: boolean;
}

/** A signed-in customer past the recycled-number check (§9): only they may see or change addresses. */
async function fullSession() {
  const session = await getSession();
  if (!session) redirect("/sign-in?next=/account/profile");
  if (!session.fullAccess) redirect("/account/verify?next=/account/profile");
  return session;
}

export async function addAddress(_prev: AddressState, form: FormData): Promise<AddressState> {
  const session = await fullSession();
  const get = (k: string) => String(form.get(k) ?? "");
  const values = { label: get("label").slice(0, 40), recipient: get("recipient").slice(0, 120), phone: get("phone").slice(0, 30), town: get("town").slice(0, 80), street: get("street").slice(0, 160), landmark: get("landmark").slice(0, 160) };
  const r = checkAddress(values);
  if (!r.ok) return { errors: translateErrors(r.errors, await actionLang()), values };
  const count = await db.address.count({ where: { customerId: session.customerId } });
  if (count >= MAX_ADDRESSES) return { ...(await localize({ error: "You can keep up to 5 addresses. Remove one to add another." })), values };
  await db.address.create({ data: { ...r.address, county: DELIVERY_COUNTY, customerId: session.customerId, isDefault: count === 0 } });
  revalidatePath("/account/profile");
  return { saved: true };
}

export async function removeAddress(form: FormData): Promise<void> {
  const session = await fullSession();
  const id = String(form.get("id") ?? "");
  const gone = await db.address.deleteMany({ where: { id, customerId: session.customerId } });
  if (gone.count) {
    // Keep one default while any address is left.
    const hasDefault = await db.address.count({ where: { customerId: session.customerId, isDefault: true } });
    if (!hasDefault) {
      const next = await db.address.findFirst({ where: { customerId: session.customerId }, orderBy: { createdAt: "desc" } });
      if (next) await db.address.update({ where: { id: next.id }, data: { isDefault: true } });
    }
  }
  revalidatePath("/account/profile");
}

export async function makeDefaultAddress(form: FormData): Promise<void> {
  const session = await fullSession();
  const id = String(form.get("id") ?? "");
  const own = await db.address.findFirst({ where: { id, customerId: session.customerId } });
  if (own) {
    await db.$transaction([
      db.address.updateMany({ where: { customerId: session.customerId }, data: { isDefault: false } }),
      db.address.update({ where: { id }, data: { isDefault: true } }),
    ]);
  }
  revalidatePath("/account/profile");
}

/** Signs out every other phone or computer; this one stays signed in. */
export async function signOutOtherDevices(): Promise<void> {
  const session = await getSession();
  if (!session) redirect("/sign-in?next=/account/profile");
  await db.session.updateMany({ where: { customerId: session.customerId, id: { not: session.id }, revokedAt: null }, data: { revokedAt: new Date() } });
  revalidatePath("/account/profile");
}

export interface DeleteState {
  error?: string;
}

async function deleteAccountInner(_prev: DeleteState, form: FormData): Promise<DeleteState> {
  const session = await fullSession();
  if (form.get("confirm") !== "yes") return { error: "Tick the box to confirm you want to delete your account." };
  await deleteCustomer(session.customerId);
  await endSession();
  redirect("/?account=deleted");
}

export async function deleteAccount(...args: Parameters<typeof deleteAccountInner>) {
  return localize(await deleteAccountInner(...args));
}
