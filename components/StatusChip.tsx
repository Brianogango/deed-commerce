import type { OrderState } from "@prisma/client";

import { STATE_LABEL, stateTone } from "@/lib/order-view";

export function StatusChip({ state }: { state: OrderState }) {
  return <span className={`status-chip tone-${stateTone(state)}`}>{STATE_LABEL[state]}</span>;
}
