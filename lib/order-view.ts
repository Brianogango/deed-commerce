import type { Fulfilment, OrderState } from "@prisma/client";

/** Customer-facing words for the order states in §7. */
export const STATE_LABEL: Record<OrderState, string> = {
  AWAITING_PAYMENT: "Awaiting payment",
  AWAITING_TRANSFER: "Awaiting transfer",
  AWAITING_CREDIT_APPROVAL: "Awaiting credit approval",
  AWAITING_VENDOR_CONFIRMATION: "Awaiting confirmation",
  PAYMENT_EXPIRED: "Payment expired",
  PAID: "Paid",
  PAID_NEEDS_RESOLUTION: "Paid · we'll contact you",
  ORDERED_FROM_VENDOR: "Ordered from partner",
  PREPARING: "Preparing",
  PARTLY_SHIPPED: "Partly shipped",
  READY_TO_COLLECT: "Ready to collect",
  UNCOLLECTED: "Not collected yet",
  OUT_FOR_DELIVERY: "On the way",
  DELIVERY_FAILED: "Delivery failed",
  COLLECTED: "Collected",
  DELIVERED: "Delivered",
  RETURN_REQUESTED: "Return requested",
  PARTLY_REFUNDED: "Partly refunded",
  REFUNDED: "Refunded",
  CANCELLED: "Cancelled",
  COMPLETED: "Completed",
  CLOSED: "Closed",
  DECLINED: "Declined",
  UNAVAILABLE: "Unavailable",
};

export const STATE_LABEL_SW: Record<OrderState, string> = {
  AWAITING_PAYMENT: "Inasubiri malipo",
  AWAITING_TRANSFER: "Inasubiri uhamisho",
  AWAITING_CREDIT_APPROVAL: "Inasubiri idhini ya mkopo",
  AWAITING_VENDOR_CONFIRMATION: "Inasubiri uthibitisho",
  PAYMENT_EXPIRED: "Muda wa malipo umeisha",
  PAID: "Imelipwa",
  PAID_NEEDS_RESOLUTION: "Imelipwa · tutawasiliana nawe",
  ORDERED_FROM_VENDOR: "Imeagizwa kwa mshirika",
  PREPARING: "Inaandaliwa",
  PARTLY_SHIPPED: "Imetumwa sehemu",
  READY_TO_COLLECT: "Tayari kuchukuliwa",
  UNCOLLECTED: "Bado haijachukuliwa",
  OUT_FOR_DELIVERY: "Iko njiani",
  DELIVERY_FAILED: "Usafirishaji haukufanikiwa",
  COLLECTED: "Imechukuliwa",
  DELIVERED: "Imefikishwa",
  RETURN_REQUESTED: "Ombi la kurudisha",
  PARTLY_REFUNDED: "Imerejeshewa pesa sehemu",
  REFUNDED: "Imerejeshewa pesa",
  CANCELLED: "Imeghairiwa",
  COMPLETED: "Imekamilika",
  CLOSED: "Imefungwa",
  DECLINED: "Imekataliwa",
  UNAVAILABLE: "Haipatikani",
};

export type Tone = "success" | "warning" | "error" | "info" | "muted";

export function stateTone(s: OrderState): Tone {
  if (["COLLECTED", "DELIVERED", "COMPLETED", "REFUNDED"].includes(s)) return "success";
  if (["READY_TO_COLLECT", "OUT_FOR_DELIVERY", "PAID", "PREPARING"].includes(s)) return "info";
  if (["AWAITING_PAYMENT", "UNCOLLECTED", "PAID_NEEDS_RESOLUTION", "RETURN_REQUESTED", "PARTLY_REFUNDED"].includes(s)) return "warning";
  if (["DELIVERY_FAILED", "DECLINED"].includes(s)) return "error";
  return "muted";
}

/** States where the customer has to do something next: these stand out and come first in their list. */
export const NEEDS_CUSTOMER: OrderState[] = ["AWAITING_PAYMENT", "READY_TO_COLLECT", "UNCOLLECTED", "DELIVERY_FAILED"];
export const needsCustomer = (s: OrderState) => NEEDS_CUSTOMER.includes(s);

export const IN_PROGRESS: OrderState[] = ["AWAITING_PAYMENT", "PAID", "PAID_NEEDS_RESOLUTION", "PREPARING", "READY_TO_COLLECT", "UNCOLLECTED", "OUT_FOR_DELIVERY", "DELIVERY_FAILED", "RETURN_REQUESTED"];
export const DONE: OrderState[] = ["COLLECTED", "DELIVERED", "COMPLETED", "PARTLY_REFUNDED", "REFUNDED"];
export const CANCELLED: OrderState[] = ["CANCELLED", "PAYMENT_EXPIRED", "CLOSED", "DECLINED", "UNAVAILABLE"];

export interface Step {
  key: string;
  title: string;
  hint: string;
  states: OrderState[];
}

/** Tracking as a route: done, now, next (A2.7). */
export function stepsFor(fulfilment: Fulfilment, pointName: string, lang: "en" | "sw" = "en"): Step[] {
  const sw = lang === "sw";
  const tail: Step[] =
    fulfilment === "COLLECT"
      ? [
          { key: "ready", title: sw ? `Tayari ${pointName}` : `Ready at ${pointName}`, hint: sw ? "Tutakutumia SMS ikifika" : "We'll SMS you when it's there", states: ["READY_TO_COLLECT", "UNCOLLECTED"] },
          { key: "done", title: sw ? "Imechukuliwa" : "Collected", hint: sw ? "Ikague, kisha toa namba yako" : "Check it, then give your code", states: ["COLLECTED", "COMPLETED"] },
        ]
      : [
          { key: "ready", title: sw ? "Iko njiani" : "Out for delivery", hint: sw ? "Mpelekaji atapiga simu kabla ya kufika" : "The rider calls before arriving", states: ["OUT_FOR_DELIVERY", "DELIVERY_FAILED"] },
          { key: "done", title: sw ? "Imefikishwa" : "Delivered", hint: sw ? "Ikague kabla mpelekaji hajaondoka" : "Check it before the rider leaves", states: ["DELIVERED", "COMPLETED"] },
        ];
  return [
    { key: "paid", title: sw ? "Imelipwa" : "Paid", hint: sw ? "Imethibitishwa na Safaricom" : "Confirmed with Safaricom", states: ["PAID", "PAID_NEEDS_RESOLUTION"] },
    { key: "prep", title: sw ? "Imefungwa na kuzibwa" : "Packed and sealed", hint: sw ? "Imekaguliwa dhidi ya namba ya siri" : "Checked against the serial", states: ["PREPARING"] },
    ...tail,
  ];
}

export function stepIndex(steps: Step[], state: OrderState): number {
  return steps.findIndex((s) => s.states.includes(state));
}
