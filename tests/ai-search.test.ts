import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));

// A stand-in for the Claude API: each test queues the responses it wants.
const queue: unknown[] = [];
const calls: Record<string, unknown>[] = [];
vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error {
    status = 529;
  }
  class Anthropic {
    static APIError = APIError;
    beta = {
      messages: {
        create: async (params: Record<string, unknown>) => {
          calls.push(structuredClone(params));
          const next = queue.shift();
          if (next instanceof Error) throw next;
          return next;
        },
      },
    };
  }
  return { default: Anthropic, APIError };
});

import { aiSearch, parseSearch, toResult } from "@/lib/ai/search";
import { currentPrice } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import { looksLikeANeed } from "@/lib/search-need";

const final = (x: object) => ({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ summary: "", understood: [], picks: [], suggestions: [], ...x }) }] });
let n = 0;
const fresh = (q: string) => `${q} ${++n}`;

beforeAll(() => {
  delete process.env.ERP_BASE_URL;
});
beforeEach(() => {
  queue.length = 0;
  calls.length = 0;
  process.env.ANTHROPIC_API_KEY = "test";
});
afterEach(() => {
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.SITE_ENV;
});

describe("which searches get the AI reading", () => {
  it("plain-words needs, not model names", () => {
    expect(looksLikeANeed("laptop for design school under 60k")).toBe(true);
    expect(looksLikeANeed("printa ya ofisi")).toBe(true);
    expect(looksLikeANeed("laptop under 40k")).toBe(true);
    expect(looksLikeANeed("thinkpad")).toBe(false);
    expect(looksLikeANeed("elitebook 840")).toBe(false);
  });
});

describe("AI search (Claude)", () => {
  it("searches the catalogue with the read-only tool, then builds cards from the catalogue", async () => {
    const all = await getProducts();
    const laptop = all.find((p) => p.departmentSlug === "laptops")!;
    queue.push(
      { stop_reason: "tool_use", content: [{ type: "tool_use", id: "t1", name: "search_catalogue", input: { query: "", max_price: 60000, min_price: null, department: "laptops", condition: "any", in_stock_only: true } }] },
      final({ summary: "A laptop for design school", understood: ["Laptops", "Design", "Under KES 60,000"], picks: [{ id: laptop.id, reason: "Strong enough for design apps" }, { id: "made-up", reason: "x" }], suggestions: ["renewed laptop 16gb", "laptop for design school under 60k"] }),
    );
    const q = fresh("laptop for design school under 60k");
    const r = (await aiSearch(q, "en"))!;
    expect(r.summary).toBe("A laptop for design school");
    expect(r.understood).toEqual(["Laptops", "Design", "Under KES 60,000"]);
    // The invented id is dropped; the price is the catalogue's.
    expect(r.picks.map((p) => p.id)).toEqual([laptop.id]);
    expect(r.picks[0]!.price).toBe(currentPrice(laptop));
    expect(r.picks[0]!.reason).toBe("Strong enough for design apps");
    expect(r.sample).toBe(false);

    expect(calls).toHaveLength(2);
    const first = calls[0] as { model: string; fallbacks: string; tools: { name: string }[]; output_config: { effort: string; format: { type: string } }; system: { text: string; cache_control: unknown }[] };
    expect(first.tools.map((t) => t.name)).toEqual(["search_catalogue"]);
    expect(first.fallbacks).toBe("default");
    expect(first.output_config).toMatchObject({ effort: "low", format: { type: "json_schema" } });
    expect(first.system[0]!.cache_control).toEqual({ type: "ephemeral" });
    const tool = (calls[1] as { messages: { content: { type: string; content: string }[] }[] }).messages.at(-1)!.content[0]!;
    expect(JSON.parse(tool.content).results.length).toBeGreaterThan(0);
  });

  it("answers a repeated search from memory", async () => {
    queue.push(final({ summary: "Printers", suggestions: ["ink tank printer"] }));
    const q = fresh("office printer please");
    await aiSearch(q, "en");
    await aiSearch(q, "en");
    expect(calls).toHaveLength(1);
  });

  it("refuses tools other than search", async () => {
    queue.push({ stop_reason: "tool_use", content: [{ type: "tool_use", id: "t9", name: "get_product_details", input: {} }] }, final({ summary: "x", suggestions: ["a"] }));
    await aiSearch(fresh("anything"), "en");
    const msgs = (calls[1] as { messages: { content: { is_error?: boolean }[] }[] }).messages;
    expect(msgs.at(-1)!.content[0]!.is_error).toBe(true);
  });

  it("a refusal, an API failure or a broken answer gives nothing, so the page keeps its keyword results", async () => {
    queue.push({ stop_reason: "refusal", content: [] });
    expect(await aiSearch(fresh("x y z"), "en")).toBeNull();
    queue.push({ stop_reason: "end_turn", content: [{ type: "text", text: "{oops" }] });
    expect(await aiSearch(fresh("x y z"), "en")).toBeNull();
  });

  it("writes in Kiswahili on the Kiswahili site", async () => {
    queue.push(final({ summary: "Printa" }));
    await aiSearch(fresh("printa ya ofisi"), "sw");
    expect((calls[0] as { system: { text: string }[] }).system[0]!.text).toContain("Kiswahili");
  });

  it("is off on the live site without a key", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    process.env.SITE_ENV = "production";
    expect(await aiSearch(fresh("laptop for school"), "en")).toBeNull();
  });
});

describe("AI search answer handling", () => {
  it("parses and trims what the model says, and drops the search the shopper already typed", async () => {
    const parsed = parseSearch(JSON.stringify({ summary: "S", understood: ["A", "A", ""], picks: [{ id: 1 }, { id: "p" }], suggestions: ["same search", "other"] }))!;
    expect(parsed.picks).toEqual([{ id: "p", reason: "" }]);
    const r = await toResult(parsed, "Same search", "en", false);
    expect(r.understood).toEqual(["A"]);
    expect(r.suggestions).toEqual(["other"]);
    expect(parseSearch("nope")).toBeNull();
  });
});

describe("sample stand-in (test sites without a key)", () => {
  it("reads the department and budget, and picks orderable products within it", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const r = (await aiSearch(fresh("laptop for university under 50k"), "en"))!;
    expect(r.sample).toBe(true);
    expect(r.understood).toEqual(["Laptops", "Under KES 50,000"]);
    expect(r.picks.length).toBeGreaterThan(0);
    for (const p of r.picks) {
      expect(p.price).toBeLessThanOrEqual(50_000);
      expect(p.orderable).toBe(true);
    }
    expect(calls).toHaveLength(0);
  });
});
