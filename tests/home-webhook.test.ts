import { beforeEach, describe, expect, it, vi } from "vitest";

const { revalidateTag } = vi.hoisted(() => ({ revalidateTag: vi.fn() }));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn, revalidateTag, revalidatePath: vi.fn() }));

import { POST } from "@/app/api/webhooks/erp/route";
import { CACHE_TAGS } from "@/lib/erp/client";
import { SIGNATURE_HEADER, signatureHeader } from "@/lib/erp/signature";

const SECRET = "home-webhook-secret";

function call(body: string, header = signatureHeader(SECRET, Math.floor(Date.now() / 1000), body)) {
  return POST(new Request("http://localhost/api/webhooks/erp", { method: "POST", body, headers: { [SIGNATURE_HEADER]: header } }));
}

describe("home.changed webhook (A1.2)", () => {
  beforeEach(() => {
    process.env.ERP_WEBHOOK_SECRET = SECRET;
    revalidateTag.mockClear();
  });

  it("refreshes the home slides at once", async () => {
    const res = await call(JSON.stringify({ id: "evt_home_1", type: "home.changed", data: {} }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, applied: "home.changed" });
    expect(revalidateTag).toHaveBeenCalledWith(CACHE_TAGS.home, { expire: 0 });
  });

  it("works without a data object and when sent twice", async () => {
    const body = JSON.stringify({ id: "evt_home_2", type: "home.changed" });
    expect((await call(body)).status).toBe(200);
    expect((await call(body)).status).toBe(200);
    expect(revalidateTag).toHaveBeenCalledTimes(2);
  });

  it("refuses an unsigned or wrongly signed request", async () => {
    const body = JSON.stringify({ id: "evt_home_3", type: "home.changed", data: {} });
    expect((await call(body, "t=1,v1=00")).status).toBe(401);
    expect((await call(body, signatureHeader("other", Math.floor(Date.now() / 1000), body))).status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("menu.changed also refreshes campaigns, so Promotions changes reach the carousel at once", async () => {
    const res = await call(JSON.stringify({ id: "evt_menu_1", type: "menu.changed", data: {} }));
    expect(res.status).toBe(200);
    for (const tag of [CACHE_TAGS.menu, CACHE_TAGS.campaigns, CACHE_TAGS.home]) expect(revalidateTag).toHaveBeenCalledWith(tag, { expire: 0 });
  });
});
