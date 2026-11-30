"use server";

import { redirect } from "next/navigation";

import { mockAdvanceRepair, mockBookRepair, mockPortalToken, mockRepair, verifyMockPortalToken } from "@/lib/erp/repairs";
import { normaliseKenyanPhone } from "@/lib/phone";
import { revalidateStore } from "@/lib/revalidate";
import { safeReturnPath } from "@/lib/site";

const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const back = (f: FormData) => safeReturnPath(str(f, "back"), "/account/repairs");

/** Sample ERP: the repair booking form. Signed links identify the customer; otherwise they type their number. */
export async function bookRepair(_prev: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const phone = verifyMockPortalToken(str(form, "t")) ?? normaliseKenyanPhone(str(form, "phone"));
  if (!phone) return { error: "Enter your phone number, like 0712 345 678." };
  const device = str(form, "device", 120);
  const reported = str(form, "reported", 160);
  if (device.length < 2) return { error: "Tell us which device." };
  if (reported.length < 3) return { error: "Tell us what's wrong." };
  const r = mockBookRepair(phone, device, reported, str(form, "serialMasked", 40) || undefined);
  revalidateStore("/account/repairs");
  redirect(`/erp-portal/repair/${r.number}?t=${mockPortalToken(phone)}&back=${encodeURIComponent(back(form))}`);
}

/** Sample ERP: approve the quote and pay (the M-Pesa prompt is assumed paid). The ERP then sends repair.status_changed. */
export async function approveQuote(form: FormData): Promise<void> {
  const number = str(form, "number", 40);
  const phone = verifyMockPortalToken(str(form, "t"));
  if (!phone || mockRepair(number)?.phone !== phone) return;
  mockAdvanceRepair(number, "approve");
  revalidateStore("/account/repairs");
  redirect(`/erp-portal/repair/${number}?t=${mockPortalToken(phone)}&back=${encodeURIComponent(back(form))}&approved=1`);
}

/** Sample ERP: play the workshop. */
export async function workshopStep(form: FormData): Promise<void> {
  const number = str(form, "number", 40);
  const phone = verifyMockPortalToken(str(form, "t"));
  if (!phone || mockRepair(number)?.phone !== phone) return;
  mockAdvanceRepair(number, form.get("step") === "diagnose" ? "diagnose" : "next");
  revalidateStore("/account/repairs");
  redirect(`/erp-portal/repair/${number}?t=${mockPortalToken(phone)}&back=${encodeURIComponent(back(form))}`);
}

/** Sample ERP: track a repair without a signed link: reference + phone. */
export async function trackRepair(_prev: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const phone = normaliseKenyanPhone(str(form, "phone"));
  const number = str(form, "number", 40).toUpperCase();
  if (!phone || mockRepair(number)?.phone !== phone) return { error: "We can't find a repair with that reference and number." };
  redirect(`/erp-portal/repair/${number}?t=${mockPortalToken(phone)}&back=/repairs`);
}
