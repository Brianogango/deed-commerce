"use server";

import { redirect } from "next/navigation";

import { erpUnsubscribe } from "@/lib/erp/accounts";

/** The unsubscribe page's one button: by the link's token, or by the address typed. */
export async function unsubscribeAction(form: FormData): Promise<void> {
  const lang = form.get("lang") === "sw" ? "sw" : "en";
  const base = lang === "sw" ? "/sw/unsubscribe" : "/unsubscribe";
  const token = String(form.get("t") ?? "");
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 150);
  let by: { token: string } | { email: string } | null = null;
  if (/^[A-Za-z0-9_-]{20,64}$/.test(token)) by = { token };
  else if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) by = { email };
  if (!by) redirect(`${base}?r=invalid`);
  const ok = await erpUnsubscribe(by);
  redirect(`${base}?r=${ok ? "done" : "failed"}`);
}
