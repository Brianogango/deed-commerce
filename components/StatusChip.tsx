import type { OrderState } from "@prisma/client";

import { getRequestLang } from "@/lib/i18n/request";
import { CANCELLED, needsCustomer, STATE_LABEL, STATE_LABEL_SW, stateTone } from "@/lib/order-view";

export function StatusChip({ state }: { state: OrderState }) {
  const labels = getRequestLang() === "sw" ? STATE_LABEL_SW : STATE_LABEL;
  return <span className={`status-chip tone-${stateTone(state)}${needsCustomer(state) ? " is-act" : ""}${CANCELLED.includes(state) ? " is-stopped" : ""}`}>{labels[state]}</span>;
}
