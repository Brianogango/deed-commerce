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

export type Tone = "success" | "warning" | "error" | "info" | "muted";

export function stateTone(s: OrderState): Tone {
  if (["COLLECTED", "DELIVERED", "COMPLETED", "REFUNDED"].includes(s)) return "success";
  if (["READY_TO_COLLECT", "OUT_FOR_DELIVERY", "PAID", "PREPARING"].includes(s)) return "info";
  if (["AWAITING_PAYMENT", "UNCOLLECTED", "PAID_NEEDS_RESOLUTION", "RETURN_REQUESTED", "PARTLY_REFUNDED"].includes(s)) return "warning";
  if (["DELIVERY_FAILED", "DECLINED"].includes(s)) return "error";
  return "muted";
}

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
export function stepsFor(fulfilment: Fulfilment, pointName: string): Step[] {
  const tail: Step[] =
    fulfilment === "COLLECT"
      ? [
          { key: "ready", title: `Ready at ${pointName}`, hint: "We'll SMS you when it's there", states: ["READY_TO_COLLECT", "UNCOLLECTED"] },
          { key: "done", title: "Collected", hint: "Check it, then give your code", states: ["COLLECTED", "COMPLETED"] },
        ]
      : [
          { key: "ready", title: "Out for delivery", hint: "The rider calls before arriving", states: ["OUT_FOR_DELIVERY", "DELIVERY_FAILED"] },
          { key: "done", title: "Delivered", hint: "Check it before the rider leaves", states: ["DELIVERED", "COMPLETED"] },
        ];
  return [
    { key: "paid", title: "Paid", hint: "Confirmed with Safaricom", states: ["PAID", "PAID_NEEDS_RESOLUTION"] },
    { key: "prep", title: "Packed and sealed", hint: "Checked against the serial", states: ["PREPARING"] },
    ...tail,
  ];
}

export function stepIndex(steps: Step[], state: OrderState): number {
  return steps.findIndex((s) => s.states.includes(state));
}
