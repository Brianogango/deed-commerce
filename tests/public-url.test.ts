import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/site", () => ({ site: { url: "https://shop.deed.co.ke" } }));
import { publicUrl } from "@/lib/public-url";

const req = (headers: Record<string, string>) => new Request("http://localhost:3100/api/portal?to=warranty", { headers });
const env = { ...process.env };
afterEach(() => { process.env = { ...env }; });

describe("publicUrl", () => {
  it("uses the host the browser asked for, not the app's inner address", () => {
    expect(publicUrl("/account/warranty", req({ host: "ecommerce.deed.co.ke", "x-forwarded-proto": "https" })).href).toBe("https://ecommerce.deed.co.ke/account/warranty");
    expect(publicUrl("/b/repairs", req({ host: "business.deed.co.ke" })).href).toBe("https://business.deed.co.ke/b/repairs");
  });
  it("falls back to the store's address when the host is missing, odd or (live) the inner one", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(publicUrl("/x", req({ host: "localhost:3100" })).href).toBe("https://shop.deed.co.ke/x");
    expect(publicUrl("/x", req({ host: "evil.example/@a" })).href).toBe("https://shop.deed.co.ke/x");
    vi.unstubAllEnvs();
  });
  it("leaves a full address (the ERP's signed link) as it is", () => {
    expect(publicUrl("https://erp.deed.co.ke/warranty/abc?t=1", req({ host: "ecommerce.deed.co.ke" })).href).toBe("https://erp.deed.co.ke/warranty/abc?t=1");
  });
});
