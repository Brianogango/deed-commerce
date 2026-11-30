"use server";


import { actionLang, translateMessage } from "@/lib/i18n/messages";
import { redirect } from "next/navigation";
import { revalidateStore } from "@/lib/revalidate";

import { addToCart, removeItem, setQuantity } from "@/lib/cart";

export interface AddState {
  status: "idle" | "added" | "error";
  message?: string;
  count?: number;
}

/** Add to cart from a product page. "Buy with M-Pesa" adds and goes straight to checkout. */
export async function addToCartAction(_prev: AddState, form: FormData): Promise<AddState> {
  const productId = String(form.get("productId") ?? "");
  const upgradeOptionIds = form.getAll("upgrade").map(String).filter(Boolean);
  const quantity = Number(form.get("quantity") ?? 1) || 1;
  const r = await addToCart({ productId, upgradeOptionIds, quantity });
  if (!r.ok) return { status: "error", message: translateMessage(r.message, await actionLang()) };
  if (form.get("intent") === "buy") redirect("/checkout");
  return { status: "added", count: r.count };
}

/** Quick add from a product card. */
export async function quickAddAction(productId: string): Promise<AddState> {
  const r = await addToCart({ productId });
  return r.ok ? { status: "added", count: r.count } : { status: "error", message: translateMessage(r.message, await actionLang()) };
}

export async function updateQuantityAction(form: FormData): Promise<void> {
  await setQuantity(String(form.get("itemId")), Number(form.get("quantity")));
  revalidateStore("/cart");
}

export async function removeItemAction(form: FormData): Promise<void> {
  await removeItem(String(form.get("itemId")));
  revalidateStore("/cart");
}
