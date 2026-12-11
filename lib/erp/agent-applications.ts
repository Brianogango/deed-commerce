import "server-only";

import { randomBytes } from "node:crypto";

import { erpCall, erpCallOrRefusal, plainText } from "./call";
import { isMockMode } from "./client";
import { ErpCommerceError } from "./commerce";

/**
 * Deed Xpress agent applications (A5.1). The applicant fills in the shop,
 * owner and documents here; the Xpress manager reviews them in the ERP (A6.4):
 * documents, a shop visit, then training and the starter kit. Payouts only ever
 * go to an M-Pesa number the applicant has verified (§9).
 *
 * ERP endpoints (to agree):
 *   POST /agent-applications        { applicantPhone, owner, shop, documents (signed links), payoutPhone, checks, acceptedTermsAt } → { applicationId, number }
 *                                   409 when the ID number is already on another open or approved application.
 *                                   The ERP copies each document into its own file store when the application arrives.
 *   GET  /agent-applications/{id}   { state, visitAt?, note? }
 * Event: agent_application.status_changed { application_id, state, note? }
 */

export type ApplicationState = "submitted" | "documents_checked" | "visit_booked" | "training" | "approved" | "declined";
const STATES: ApplicationState[] = ["submitted", "documents_checked", "visit_booked", "training", "approved", "declined"];
export const isApplicationState = (s: unknown): s is ApplicationState => typeof s === "string" && (STATES as string[]).includes(s);

export const SHOP_TYPES = ["phones", "electronics", "cyber", "pharmacy", "general", "other"] as const;
export type ShopType = (typeof SHOP_TYPES)[number];

export interface AgentApplicationInput {
  applicantPhone: string;
  owner: { name: string; idNumber: string; kraPin: string; email?: string };
  shop: { name: string; location: string; lat?: number; lng?: number; hours: string; type: ShopType; photoUrl: string };
  documents: { idFront: string; idBack: string; kraPin: string; permit: string };
  payoutPhone: string;
  /** How the store proved the numbers: the sign-in number by SMS code; the payout number is that one or its own SMS code. */
  checks: { phoneVerifiedBy: "sms_code"; payoutVerifiedBy: "sign_in" | "sms_code" };
  acceptedTermsAt: string;
}

export type SubmitResult = { ok: true; applicationId: string; number: string } | { ok: false; field?: "idNumber"; error: string };

export const DUPLICATE_ID = "This ID number is already on another application. If it's yours, contact us and we'll sort it out.";

export interface ApplicationStatus {
  state: ApplicationState;
  visitAt?: string;
  note?: string;
}

export async function submitApplication(input: AgentApplicationInput): Promise<SubmitResult> {
  if (!isMockMode()) {
    const r = await erpCallOrRefusal<{ applicationId?: unknown; number?: unknown } | null>("POST", "/agent-applications", input);
    if (!r.ok) {
      if (r.status === 409) return { ok: false, field: "idNumber", error: DUPLICATE_ID };
      console.error("[agent-apply] the ERP refused the application", r.status, r.error);
      return { ok: false, error: "We couldn't send your application. Check the details and try again." };
    }
    const applicationId = plainText(r.data?.applicationId, 80);
    const number = plainText(r.data?.number, 40);
    if (!applicationId || !number) throw new ErpCommerceError("Unexpected reply from POST /agent-applications");
    return { ok: true, applicationId, number };
  }
  // As the ERP: one ID number, one applicant (another phone with the same ID is refused).
  const holder = mock.ids.get(input.owner.idNumber);
  if (holder && holder !== input.applicantPhone) return { ok: false, field: "idNumber", error: DUPLICATE_ID };
  mock.ids.set(input.owner.idNumber, input.applicantPhone);
  mock.n += 1;
  const applicationId = `xa_${randomBytes(6).toString("hex")}`;
  mock.items.set(applicationId, { state: "submitted" });
  // Unique across restarts of the test server, as the ERP's own numbering is.
  return { ok: true, applicationId, number: `XA-${String(Date.now()).slice(-5)}${mock.n}` };
}

export async function applicationStatus(applicationId: string): Promise<ApplicationStatus | null> {
  if (!isMockMode()) {
    const r = await erpCall<Record<string, unknown> | null>("GET", `/agent-applications/${encodeURIComponent(applicationId)}`);
    if (!r || !isApplicationState(r.state)) return null;
    return { state: r.state, visitAt: plainText(r.visitAt, 40), note: plainText(r.note) };
  }
  return mock.items.get(applicationId) ?? null;
}

// ---------------------------------------------------------------- mock (test sites)

interface MockApplications {
  n: number;
  items: Map<string, ApplicationStatus>;
  ids: Map<string, string>;
}
const g = globalThis as unknown as { __deedMockAgentApps?: MockApplications };
const mock: MockApplications = (g.__deedMockAgentApps ??= { n: 0, items: new Map(), ids: new Map() });
mock.ids ??= new Map();

/** Test sites only: the Xpress manager moves the application on, as in the ERP (A6.4). */
export function mockAdvanceApplication(applicationId: string): ApplicationStatus | null {
  if (!isMockMode() || process.env.SITE_ENV === "production") throw new Error("Mock ERP controls are only available on the sample catalogue.");
  const a = mock.items.get(applicationId);
  if (!a) return null;
  const next: Partial<Record<ApplicationState, ApplicationState>> = { submitted: "documents_checked", documents_checked: "visit_booked", visit_booked: "training", training: "approved" };
  if (next[a.state]) a.state = next[a.state]!;
  if (a.state === "visit_booked") a.visitAt = new Date(Date.now() + 2 * 86_400_000).toISOString();
  return { ...a };
}
