import { afterEach, expect, it, vi } from "vitest";
import { sendWithRecovery } from "@/lib/erp/read-retry";
import { mayPurchase } from "@/lib/business/roles";
import { GET as portal } from "@/app/api/portal/route";
import { GET, POST } from "@/app/api/ops/contacts/route";

vi.mock("@/lib/auth/session", () => ({ getSession: async () => ({ fullAccess: true, customer: { phone: null } }) }));
vi.mock("@/lib/erp/client", () => ({ isMockMode: () => false }));
vi.mock("@/lib/erp/repairs", () => ({ portalLinkFor: async () => "https://test-erp.deed.co.ke/portal?token=private" }));

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("only retries transient reads once, even after a timeout", async () => {
  const send = vi.fn().mockRejectedValueOnce(new DOMException("slow", "TimeoutError")).mockResolvedValue(new Response(null, { status: 503 }));
  expect((await sendWithRecovery("GET", send)).status).toBe(503);
  expect(send).toHaveBeenCalledTimes(2);
});
it("does not replay writes, refusals or long rate limits", async () => {
  for (const [method, status] of [["POST", 503], ["GET", 403], ["GET", 429]] as const) {
    const send = vi.fn().mockResolvedValue(new Response(null, { status, headers: { "Retry-After": "45" } }));
    await sendWithRecovery(method, send);
    expect(send).toHaveBeenCalledTimes(1);
  }
});
it("requires both an approved business and its ERP link", () => {
  for (const status of ["pending_review", "declined", "active"]) {
    for (const erpCompanyId of [null, "company"]) {
      expect(mayPurchase({ roles: ["admin"], organisation: { status, erpCompanyId } })).toBe(status === "active" && !!erpCompanyId);
    }
  }
});
it("checks only the portal origin and offers support when the test gateway challenges the customer", async () => {
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));
  vi.stubGlobal("fetch", fetch);
  const reply = await portal(new Request("https://shop.example/api/portal?to=repair_new"));
  expect(String(fetch.mock.calls[0]![0])).toBe("https://test-erp.deed.co.ke/");
  expect(reply.headers.get("location")).toBe("https://shop.example/account/support/new?repair=1");
});
it("keeps operations private even if no key is configured", async () => {
  vi.stubEnv("CONTACT_OPS_SECRET", "");
  const req = new Request("https://shop.example/api/ops/contacts");
  expect((await GET(req)).status).toBe(401);
  expect((await POST(req)).status).toBe(401);
});
