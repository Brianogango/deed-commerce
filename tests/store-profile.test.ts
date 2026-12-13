import { afterEach, describe, expect, it } from "vitest";

import { setStoreProfile, site } from "@/lib/site";
import { parseStoreProfile } from "@/lib/store-profile";

afterEach(() => setStoreProfile(null));

describe("store contact details from the ERP", () => {
  it("reads the ERP's store profile", () => {
    const p = parseStoreProfile({
      phoneDisplay: "0712 345 678",
      phoneCall: "254712345678",
      whatsapp: "254712345679",
      email: "hello@deed.co.ke",
      supportHours: "Mon–Sat, 8:30am–6:30pm",
      social: {
        instagram: { handle: "deedtech", url: "https://www.instagram.com/deedtech" },
        telegram: { handle: "", url: "https://t.me/deedtech" },
        tiktok: { handle: "x", url: "javascript:alert(1)" },
      },
      meta: { configured: true },
    });
    expect(p).toMatchObject({ phoneDisplay: "0712 345 678", whatsapp: "254712345679", email: "hello@deed.co.ke", configured: true });
    expect(p?.social.map((s) => s.network)).toEqual(["instagram", "telegram"]);
  });

  it("uses the ERP's values over the environment, and the environment for anything left empty", () => {
    const before = { email: site.email, phone: site.phoneDisplay };
    setStoreProfile(parseStoreProfile({ whatsapp: "254711111111", social: {}, meta: { configured: true } }));
    expect(site.whatsapp).toBe("254711111111");
    expect(site.email).toBe(before.email);
    expect(site.phoneDisplay).toBe(before.phone);
    // Saved in the ERP with no social links: the footer shows none.
    expect(site.social).toEqual([]);
  });

  it("keeps the default social links until the ERP's contact settings are saved", () => {
    setStoreProfile(parseStoreProfile({ social: {}, meta: { configured: false } }));
    expect(site.social.map((s) => s.network)).toEqual(["instagram", "tiktok"]);
  });

  it("ignores a body that isn't a profile", () => {
    expect(parseStoreProfile(null)).toBeNull();
    expect(parseStoreProfile("nope")).toBeNull();
  });
});
