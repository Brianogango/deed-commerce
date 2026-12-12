import "server-only";

import { getAgentForCustomer } from "./agents";
import { requirePhoneSession } from "./auth/session";

/**
 * Agents sign in like customers (phone and SMS code, a passkey or email) and must
 * be a registered agent in the ERP. The agent is found by the ERP agent id saved
 * on the account, not by the phone number (lib/agents.ts, getAgentForCustomer).
 */
export async function requireAgent(next: string) {
  const session = await requirePhoneSession(next);
  const agent = await getAgentForCustomer(session.customer);
  return { session, agent };
}
