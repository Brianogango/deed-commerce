import { beforeEach, describe, expect, it, vi } from "vitest";

const expired: string[] = [];
const pages: Array<[string, string | undefined]> = [];
let forgot = 0;
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn, revalidateTag: (tag: string) => void expired.push(tag), revalidatePath: () => undefined }));
vi.mock("@/lib/erp/client", () => ({ forgetSharedCatalogue: () => void forgot++, getProducts: async () => [] }));
vi.mock("next/server", () => ({ after: () => undefined }));
vi.mock("@/lib/revalidate", () => ({ revalidateStore: (path: string, type?: string) => void pages.push([path, type]) }));

import { signatureHeader, SIGNATURE_HEADER } from "@/lib/erp/signature";
import { expireTags, parseRefresh, peerOrigins, peerSecret, refreshStorePage } from "@/lib/refresh";
import { POST } from "@/app/api/internal/refresh/route";

const SECRET = "test-webhook-secret";
const now = () => Math.floor(Date.now() / 1000);
const call = (body: string, headers: Record<string, string> = {}) =>
  POST(new Request("http://127.0.0.1:3101/api/internal/refresh", { method: "POST", body, headers }));
const signed = (body: string, key = peerSecret({ ERP_WEBHOOK_SECRET: SECRET })!, at = now()) => ({ [SIGNATURE_HEADER]: signatureHeader(key, at, body) });

beforeEach(() => {
  expired.length = 0; pages.length = 0; forgot = 0;
  vi.unstubAllEnvs(); vi.unstubAllGlobals();
  vi.stubEnv("ERP_WEBHOOK_SECRET", SECRET);
});

describe("the other copies of the shop", () => {
  it("are every port in SHOP_PORTS except this copy's own", () => {
    expect(peerOrigins({ PORT: "3101", SHOP_PORTS: "3100,3101,3102" })).toEqual(["http://127.0.0.1:3100", "http://127.0.0.1:3102"]);
    expect(peerOrigins({ PORT: "3100", SHOP_PORTS: " 3100 , 3101 ,3101, x, 99999999 " })).toEqual(["http://127.0.0.1:3101"]);
  });

  it("are nobody when the shop runs as one copy", () => {
    expect(peerOrigins({ PORT: "3100" })).toEqual([]);
    expect(peerOrigins({ PORT: "3100", SHOP_PORTS: "" })).toEqual([]);
    expect(peerOrigins({ PORT: "3100", SHOP_PORTS: "3100" })).toEqual([]);
  });

  it("sign with a key made from the webhook secret, never the secret itself", () => {
    const key = peerSecret({ ERP_WEBHOOK_SECRET: SECRET });
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(key).not.toContain(SECRET);
    expect(peerSecret({})).toBeUndefined();
  });
});

describe("a refresh done in this copy and sent to the others", () => {
  it("expires here and tells each other copy once, signed", async () => {
    vi.stubEnv("PORT", "3100"); vi.stubEnv("SHOP_PORTS", "3100,3101,3102");
    const sent: Array<{ url: string; body: string; sig: string | null }> = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => { sent.push({ url, body: String(init.body), sig: new Headers(init.headers).get(SIGNATURE_HEADER) }); return new Response("{}"); });
    expireTags(["catalog", "product:1"], { catalogue: true });
    expireTags(["menu", "catalog"]);
    refreshStorePage("/p/dell-latitude", "page");
    expect(expired).toEqual(["catalog", "product:1", "menu", "catalog"]);
    expect(forgot).toBe(1);
    expect(pages).toEqual([["/p/dell-latitude", "page"]]);
    await new Promise((r) => setTimeout(r, 20));
    // Three calls in one request became one note to each of the two other copies.
    expect(sent.map((s) => s.url).sort()).toEqual(["http://127.0.0.1:3101/api/internal/refresh", "http://127.0.0.1:3102/api/internal/refresh"]);
    expect(JSON.parse(sent[0]!.body)).toEqual({ tags: ["catalog", "product:1", "menu"], paths: [["/p/dell-latitude", "page"]], catalogue: true });
    // And the receiving copy accepts exactly what was sent.
    const res = await call(sent[0]!.body, { [SIGNATURE_HEADER]: sent[0]!.sig! });
    expect(res.status).toBe(200);
  });

  it("sends nothing when there is only one copy", async () => {
    vi.stubEnv("PORT", "3100");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expireTags(["catalog"], { catalogue: true });
    await new Promise((r) => setTimeout(r, 20));
    expect(expired).toEqual(["catalog"]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("still refreshes here when another copy cannot be reached", async () => {
    vi.stubEnv("PORT", "3100"); vi.stubEnv("SHOP_PORTS", "3100,3101");
    vi.stubGlobal("fetch", async () => { throw new Error("connect ECONNREFUSED"); });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expireTags(["home"]);
    await new Promise((r) => setTimeout(r, 20));
    expect(expired).toEqual(["home"]);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("/api/internal/refresh", () => {
  const body = JSON.stringify({ tags: ["catalog", "product:9"], paths: [["/renewed/[slug]", "page"]], catalogue: true });

  it("does the refresh for a signed note from another copy", async () => {
    const res = await call(body, signed(body));
    expect(res.status).toBe(200);
    expect(expired).toEqual(["catalog", "product:9"]);
    expect(pages).toEqual([["/renewed/[slug]", "page"]]);
    expect(forgot).toBe(1);
  });

  it("turns away anything unsigned, wrongly signed, old, or signed with the ERP's own webhook secret", async () => {
    expect((await call(body)).status).toBe(404);
    expect((await call(body, signed(body, "0".repeat(64)))).status).toBe(404);
    expect((await call(body, signed(body, SECRET))).status).toBe(404);
    expect((await call(body, signed(body, undefined, now() - 3600))).status).toBe(404);
    expect((await call(body + " ", signed(body))).status).toBe(404);
    expect(expired).toEqual([]);
  });

  it("turns away a correctly signed note that came through Nginx (from outside)", async () => {
    expect((await call(body, { ...signed(body), "x-real-ip": "203.0.113.9" })).status).toBe(404);
    expect((await call(body, { ...signed(body), "x-forwarded-for": "203.0.113.9" })).status).toBe(404);
    expect((await call(body, { ...signed(body), "x-forwarded-for": "127.0.0.1, 203.0.113.9" })).status).toBe(404);
    // Next.js adds this machine's own address to a direct call: that is another copy, and is let in.
    expect(expired).toEqual([]);
    expect((await call(body, { ...signed(body), "x-forwarded-for": "::ffff:127.0.0.1" })).status).toBe(200);
    expired.length = 0;
    expect(expired).toEqual([]);
  });

  it("refuses a note that is not a refresh", async () => {
    for (const bad of ["not json", "{}", JSON.stringify({ tags: [1], paths: [] }), JSON.stringify({ tags: [], paths: [["no-slash"]] }), JSON.stringify({ tags: [], paths: [["/x", "everything"]] }), JSON.stringify({ tags: Array(601).fill("t"), paths: [] })]) {
      expect((await call(bad, signed(bad))).status, bad.slice(0, 30)).toBe(400);
    }
    expect(parseRefresh({ tags: ["a"], paths: [["/x"]], catalogue: "yes" })).toEqual({ tags: ["a"], paths: [["/x", undefined]], catalogue: false });
  });
});
