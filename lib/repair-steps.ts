import type { RepairState } from "./erp/repairs";

/** The usual path of a repair, in order. */
export const REPAIR_PATH: RepairState[] = ["booked", "diagnosing", "quote_ready", "approved", "in_repair", "ready", "collected"];
/** States a repair ends in. */
export const REPAIR_ENDS: RepairState[] = ["collected", "declined", "cancelled"];

/**
 * The steps to draw on the track page: the usual path, with the quote steps
 * only when there was a quote (warranty and fixed-price jobs skip them), and
 * for a repair that ended early, the steps it reached and then how it ended.
 */
export function trackSteps(r: { state: RepairState; steps: Partial<Record<RepairState, string>>; quote?: number }): RepairState[] {
  const hadQuote = Boolean(r.quote || r.steps.quote_ready || r.steps.approved || r.state === "quote_ready" || r.state === "approved");
  const path = REPAIR_PATH.filter((s) => hadQuote || (s !== "quote_ready" && s !== "approved"));
  if (r.state !== "declined" && r.state !== "cancelled") return path;
  return [...path.filter((s) => s === "booked" || r.steps[s]), r.state];
}
