import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/erp/client", () => ({ createLead: vi.fn(), subscribeEmail: vi.fn(async () => undefined) }));

import { subscribe } from "@/app/actions";
import { subscribeEmail } from "@/lib/erp/client";

function form(values: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}

describe("footer email sign-up (A1.1)", () => {
  it("sends a valid address to the ERP in lower case with the page language", async () => {
    const state = await subscribe({ status: "idle" }, form({ email: " Wanjiru@Example.com ", lang: "sw" }));
    expect(state.status).toBe("sent");
    expect(subscribeEmail).toHaveBeenCalledWith({ email: "wanjiru@example.com", lang: "sw", source: "footer" });
  });

  it("keeps what was typed when the address is wrong", async () => {
    const state = await subscribe({ status: "idle" }, form({ email: "wanjiru@" }));
    expect(state).toEqual({ status: "invalid", email: "wanjiru@" });
  });

  it("drops bots that fill the hidden field", async () => {
    vi.mocked(subscribeEmail).mockClear();
    const state = await subscribe({ status: "idle" }, form({ email: "a@b.co", website: "spam" }));
    expect(state.status).toBe("sent");
    expect(subscribeEmail).not.toHaveBeenCalled();
  });

  it("says so when the ERP can't take it", async () => {
    vi.mocked(subscribeEmail).mockRejectedValueOnce(new Error("down"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const state = await subscribe({ status: "idle" }, form({ email: "a@b.co" }));
    expect(state).toEqual({ status: "failed", email: "a@b.co" });
  });
});
