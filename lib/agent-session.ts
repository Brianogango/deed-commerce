import "server-only";

import { getAgentByPhone } from "./agents";
import { requireSession } from "./auth/session";

/** Agents sign in with their phone and an SMS code, like customers (§9), and must be a registered agent in the ERP. */
export async function requireAgent(next: string) {
  const session = await requireSession(next);
  const agent = await getAgentByPhone(session.customer.phone);
  return { session, agent };
}
