"use server";


import { actionLang, translateMessage } from "@/lib/i18n/messages";
import { redirect } from "next/navigation";
import { revalidateStore } from "@/lib/revalidate";

import { addToCart, clearCart, loadCart, removeItem, setQuantity } from "@/lib/cart";
import { getSession } from "@/lib/auth/session";
import { forgetPromo, normalisePromo, priceWithPromo, rememberPromo } from "@/lib/promo";
import { getProduct, getProducts } from "@/lib/erp/client";
import { setupFor } from "@/lib/recommend";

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
  // "Add to your order": only accessories the ERP suggests for this product, each as its own line.
  const picked = form.getAll("addon").map(String).filter(Boolean);
  let count = r.count;
  if (picked.length) {
    const allowed = new Set((await getProduct(productId))?.addOnIds ?? []);
    for (const id of picked.filter((x) => allowed.has(x))) {
      const a = await addToCart({ productId: id });
      if (a.ok) count = a.count;
    }
  }
  if (form.get("intent") === "buy") redirect("/checkout");
  return { status: "added", count };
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

export async function clearCartAction(): Promise<void> {
  await clearCart();
  revalidateStore("/cart");
}

/**
 * "Complete your setup": adds the chosen suggestions for one product. The list is
 * worked out again here, so only what the page could have offered gets added.
 */
export async function addSetupAction(productId: string, ids: string[]): Promise<AddState> {
  const product = await getProduct(String(productId));
  if (!product || !Array.isArray(ids)) return { status: "error", message: translateMessage("That item is no longer on the store.", await actionLang()) };
  const offered = new Set(setupFor(product, await getProducts()).map((i) => i.product.id));
  const chosen = [...new Set(ids.map(String))].filter((id) => offered.has(id)).slice(0, 6);
  if (!chosen.length) return { status: "error", message: translateMessage("That item is no longer available.", await actionLang()) };
  let count: number | undefined;
  for (const id of chosen) {
    const r = await addToCart({ productId: id });
    if (!r.ok) return { status: "error", message: translateMessage(r.message, await actionLang()), count };
    count = r.count;
  }
  return { status: "added", count };
}

export interface PromoState {
  status: "idle" | "applied" | "error";
  message?: string;
}

/**
 * Cart "Promo code · Apply" (A2.2): the ERP says what the code takes off this cart now. A valid code
 * is remembered for checkout, where the hold checks it again with the paying phone number.
 */
export async function applyPromoAction(_prev: PromoState, form: FormData): Promise<PromoState> {
  const lang = await actionLang();
  const code = normalisePromo(String(form.get("code") ?? ""));
  if (!code) return { status: "error", message: translateMessage("Enter the code as written, letters and numbers only.", lang) };
  const cart = await loadCart();
  const lines = cart.lines.filter((l) => l.available);
  if (!lines.length) return { status: "error", message: translateMessage("Your cart is empty.", lang) };
  const session = await getSession();
  const r = await priceWithPromo(code, lines, session?.customer.phone ?? null, session?.customerId ?? "guest").catch(() => null);
  if (!r) return { status: "error", message: translateMessage("We can't check codes right now. Try again in a moment.", lang) };
  if (!r.valid) return { status: "error", message: translateMessage(r.message, lang) };
  await rememberPromo(r.code);
  revalidateStore("/cart");
  revalidateStore("/checkout");
  return { status: "applied" };
}

export async function removePromoAction(): Promise<void> {
  await forgetPromo();
  revalidateStore("/cart");
  revalidateStore("/checkout");
}
