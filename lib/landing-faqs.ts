import { getDeliveryRates } from "@/lib/erp/client";
import { deliverySummary, homeFaqs, type HomeFaq } from "@/lib/home-faq";

/** The store's own answers (delivery, paying, returns …), as on the home page, so the two never differ. */
export async function storeFaqs(): Promise<Record<"reliable" | "pay" | "delivery" | "returns" | "tradeIn" | "business", HomeFaq>> {
  const rates = await getDeliveryRates().catch(() => []);
  const [reliable, pay, delivery, returns, tradeIn, business] = homeFaqs("en", deliverySummary(rates), Number(process.env.DELIVERY_FEE_NAIROBI ?? 350), 6) as [HomeFaq, HomeFaq, HomeFaq, HomeFaq, HomeFaq, HomeFaq];
  return { reliable, pay, delivery, returns, tradeIn, business };
}
