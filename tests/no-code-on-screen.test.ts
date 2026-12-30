import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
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

const notSent = () => new Response(JSON.stringify({ sent: false, reason: "not_on_allow_list" }), { status: 200, headers: { "Content-Type": "application/json" } });

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "node_modules" || name.startsWith(".") ? [] : sources(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

// The test site is on the public internet. A sign-in code on the page would let
// anyone sign in as any phone number or email address.
describe("a sign-in code never reaches the screen", () => {
  it("a running site keeps no unsent code, even on the test site", async () => {
    delete process.env.VITEST;
    vi.stubGlobal("fetch", vi.fn(async () => notSent()));
    vi.spyOn(console, "info").mockImplementation(() => {});
    const { sendSms, devLastCode } = await import("@/lib/sms");
    const { sendEmail, devLastEmailCode } = await import("@/lib/email");
    await sendSms("+254712345678", "Deed: your code is 123456", { code: "123456" });
    await sendEmail({ to: "jane@example.com", subject: "Your code", text: "123456" }, { code: "123456" });
    expect(devLastCode("+254712345678")).toBeUndefined();
    expect(devLastEmailCode("jane@example.com")).toBeUndefined();
  });

  it("no page or component reads an unsent code", () => {
    const readers = [...sources("app"), ...sources("components")].filter((path) => /devLastCode|devLastEmailCode/.test(readFileSync(path, "utf8")));
    expect(readers).toEqual([]);
  });
});
