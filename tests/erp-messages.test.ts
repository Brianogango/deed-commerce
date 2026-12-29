import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// The real module opens the store database; only this switch is needed here.
vi.mock("@/lib/erp/client", () => ({ isMockMode: () => !process.env.ERP_BASE_URL }));

const env = { ...process.env };
beforeEach(() => {
  process.env.ERP_BASE_URL = "https://erp.example";
  process.env.ERP_API_KEY = "k";
  process.env.SITE_ENV = "staging";
});
afterEach(() => {
  process.env = { ...env };
  vi.unstubAllGlobals();
  vi.resetModules();
});

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("messages go out through the ERP", () => {
  it("posts an SMS to the ERP and shows no code when it was sent", async () => {
    const fetchMock = vi.fn(async () => reply({ sent: true, channel: "sms" }));
    vi.stubGlobal("fetch", fetchMock);
    const { sendSms, devLastCode } = await import("@/lib/sms");
    await sendSms("+254712345678", "Deed: your code is 123456", { code: "123456" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://erp.example/api/public/v1/commerce/messages");
    expect(JSON.parse(String(init.body))).toEqual({ channel: "sms", to: "+254712345678", text: "Deed: your code is 123456" });
    expect(devLastCode("+254712345678")).toBeUndefined();
  });

  it("keeps the code for the screen when the test ERP doesn't send", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reply({ sent: false, reason: "test_erp" })));
    const { sendEmail, devLastEmailCode } = await import("@/lib/email");
    await sendEmail({ to: "Jane@Example.com", subject: "Your code", text: "123456" }, { code: "123456" });
    expect(devLastEmailCode("jane@example.com")).toBe("123456");
  });

  it("on the live site, a message the ERP didn't send is an error and no code is kept", async () => {
    process.env.SITE_ENV = "production";
    vi.stubGlobal("fetch", vi.fn(async () => reply({ sent: false, reason: "failed", detail: "SMS provider down" })));
    const { sendSms, devLastCode } = await import("@/lib/sms");
    await expect(sendSms("+254712345678", "x", { code: "1" })).rejects.toThrow(/SMS not sent/);
    expect(devLastCode("+254712345678")).toBeUndefined();
  });

  it("an unreachable ERP counts as not sent", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("connect ECONNREFUSED"); }));
    const { erpSendMessage } = await import("@/lib/erp/messages");
    expect(await erpSendMessage({ channel: "email", to: "a@b.co", subject: "s", text: "t" })).toMatchObject({ sent: false, reason: "unreachable" });
  });
});
