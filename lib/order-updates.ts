/**
 * What happened to a customer's order or return, in a line they can act on. These are the
 * notices shown on the site itself (the bell, the notifications page, the notice that slides
 * in while they are browsing): a text or email can be missed or not sent, the site cannot.
 */
export interface CustomerUpdate {
  /** Stable for one event, so it is never announced twice. */
  id: string;
  /** When the store learned of it (ISO). */
  at: string;
  text: string;
  /** Where the customer goes to see or act on it. */
  href: string;
}

type Lang = "en" | "sw";

const ORDER: Record<Lang, Record<string, (n: string) => string>> = {
  en: {
    AWAITING_PAYMENT: (n) => `Order ${n} is confirmed. You can pay for it now.`,
    UNAVAILABLE: (n) => `Sorry, we couldn't get order ${n} for you. Nothing was charged.`,
    PAYMENT_EXPIRED: (n) => `Order ${n} wasn't paid in time, so its items were released.`,
    PAID: (n) => `Payment received for order ${n}. We're getting it ready.`,
    PAID_NEEDS_RESOLUTION: (n) => `Order ${n}: your payment came in after the hold ended. We'll contact you within one business day.`,
    ORDERED_FROM_VENDOR: (n) => `Order ${n} has been ordered in for you.`,
    PREPARING: (n) => `Order ${n} is being prepared.`,
    PARTLY_SHIPPED: (n) => `Part of order ${n} is on its way.`,
    READY_TO_COLLECT: (n) => `Order ${n} is ready to collect. Bring your collection code.`,
    UNCOLLECTED: (n) => `Order ${n} is still waiting for you at the shop.`,
    OUT_FOR_DELIVERY: (n) => `Order ${n} is on its way to you.`,
    DELIVERY_FAILED: (n) => `We couldn't deliver order ${n}. We'll contact you to arrange it again.`,
    COLLECTED: (n) => `Order ${n} has been collected. Enjoy it.`,
    DELIVERED: (n) => `Order ${n} has been delivered. Enjoy it.`,
    CANCELLED: (n) => `Order ${n} was cancelled.`,
    REFUNDED: (n) => `Order ${n} has been refunded.`,
    PARTLY_REFUNDED: (n) => `Part of order ${n} has been refunded.`,
  },
  sw: {
    AWAITING_PAYMENT: (n) => `Oda ${n} imethibitishwa. Unaweza kuilipia sasa.`,
    UNAVAILABLE: (n) => `Samahani, hatukuweza kukupatia oda ${n}. Hujatozwa chochote.`,
    PAYMENT_EXPIRED: (n) => `Oda ${n} haikulipwa kwa wakati, kwa hiyo bidhaa zake zimeachiliwa.`,
    PAID: (n) => `Malipo ya oda ${n} yamepokelewa. Tunaiandaa.`,
    PAID_NEEDS_RESOLUTION: (n) => `Oda ${n}: malipo yako yalifika baada ya muda wa kushikiliwa kuisha. Tutawasiliana nawe ndani ya siku moja ya kazi.`,
    ORDERED_FROM_VENDOR: (n) => `Oda ${n} imeagizwa kwa ajili yako.`,
    PREPARING: (n) => `Oda ${n} inaandaliwa.`,
    PARTLY_SHIPPED: (n) => `Sehemu ya oda ${n} iko njiani.`,
    READY_TO_COLLECT: (n) => `Oda ${n} iko tayari kuchukuliwa. Njoo na namba yako ya kuchukulia.`,
    UNCOLLECTED: (n) => `Oda ${n} bado inakusubiri dukani.`,
    OUT_FOR_DELIVERY: (n) => `Oda ${n} iko njiani kuja kwako.`,
    DELIVERY_FAILED: (n) => `Hatukuweza kufikisha oda ${n}. Tutawasiliana nawe kupanga tena.`,
    COLLECTED: (n) => `Oda ${n} imechukuliwa. Ifurahie.`,
    DELIVERED: (n) => `Oda ${n} imefikishwa. Ifurahie.`,
    CANCELLED: (n) => `Oda ${n} imeghairiwa.`,
    REFUNDED: (n) => `Oda ${n} imerejeshewa pesa.`,
    PARTLY_REFUNDED: (n) => `Sehemu ya oda ${n} imerejeshewa pesa.`,
  },
};

const RETURN: Record<Lang, Record<string, (n: string) => string>> = {
  en: {
    APPROVED: (n) => `Your return ${n} was approved.`,
    DECLINED: (n) => `Your return ${n} was not approved. See why.`,
    RECEIVED: (n) => `We've received the item for return ${n}.`,
    PARTLY_REFUNDED: (n) => `Part of the refund for return ${n} has been sent.`,
    REFUNDED: (n) => `The refund for return ${n} has been sent.`,
    REPLACED: (n) => `Return ${n}: your replacement has been arranged.`,
  },
  sw: {
    APPROVED: (n) => `Ombi lako la kurudisha ${n} limekubaliwa.`,
    DECLINED: (n) => `Ombi lako la kurudisha ${n} halikukubaliwa. Angalia sababu.`,
    RECEIVED: (n) => `Tumepokea bidhaa ya urudishaji ${n}.`,
    PARTLY_REFUNDED: (n) => `Sehemu ya pesa za urudishaji ${n} imetumwa.`,
    REFUNDED: (n) => `Pesa za urudishaji ${n} zimetumwa.`,
    REPLACED: (n) => `Urudishaji ${n}: bidhaa mbadala imepangwa.`,
  },
};

/** The line for an order's new state, or null for a state that tells the customer nothing new (their own action, bookkeeping). */
export function orderUpdateText(state: string, orderNumber: string, lang: Lang): string | null {
  return ORDER[lang][state]?.(orderNumber) ?? null;
}

/** The line for a return's new state, or null while it is only waiting to be looked at. */
export function returnUpdateText(state: string, returnNumber: string, lang: Lang): string | null {
  return RETURN[lang][state]?.(returnNumber) ?? null;
}

/** An order awaiting payment is paid on its own page; every other update opens the order. */
export function orderUpdateHref(state: string, orderNumber: string): string {
  const n = encodeURIComponent(orderNumber);
  return state === "AWAITING_PAYMENT" ? `/orders/${n}/pay` : `/orders/${n}`;
}

/** How many of these the customer has not seen (newer than the moment they last looked). */
export function unseenCount(items: Pick<CustomerUpdate, "at">[], seenAt: number): number {
  return items.filter((i) => new Date(i.at).getTime() > seenAt).length;
}
