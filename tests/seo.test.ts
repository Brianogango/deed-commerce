import { describe, expect, it } from "vitest";

import { ICON_SPRITE, ICON_SPRITE_URL } from "@/components/Icon";
import { parseLocationList, parseProductList } from "@/lib/erp/parse";
import { mockLocations, mockProducts } from "@/lib/erp/mock-data";
import { DEFAULT_SHARE_IMAGE, pageMeta, productShareImage } from "@/lib/i18n";
import { itemListLd, openingHoursLd, productLd, storesLd } from "@/lib/structured-data";

const products = parseProductList(mockProducts);
type Json = Record<string, unknown>;

describe("link previews (Open Graph)", () => {
  it("every page gets the full set, with the default picture when it has none", () => {
    const og = pageMeta("en", "/deals").openGraph;
    expect(og).toMatchObject({ url: "/deals", siteName: "Deed Technologies", locale: "en_KE", type: "website" });
    expect(og.images).toEqual([DEFAULT_SHARE_IMAGE]);
    expect(pageMeta("sw", "/deals").openGraph).toMatchObject({ url: "/sw/deals", locale: "sw_KE" });
  });

  it("a product's own photo is shared; illustrations and SVGs are not", () => {
    const photo = { url: "https://erp.example/p/1.jpg", alt: "", width: 1200, height: 900 };
    expect(productShareImage([{ url: "/standin/laptop-1.svg", alt: "", width: 1, height: 1 }, photo], "ThinkPad")).toEqual({ ...photo, alt: "ThinkPad" });
    expect(productShareImage([{ url: "/sample/laptop-silver.svg", alt: "", width: 1, height: 1 }], "ThinkPad")).toBeUndefined();
  });
});

describe("structured data", () => {
  it("offers carry a delivery rate and transit time, and full image addresses", () => {
    const p = products.find((x) => x.images.length)!;
    const ld = productLd(p) as Json & { offers: Json & { shippingDetails: Json & { deliveryTime: Json } }; image: string[] };
    expect(ld.offers.shippingDetails.shippingRate).toMatchObject({ currency: "KES" });
    expect(ld.offers.shippingDetails.deliveryTime.transitTime).toBeDefined();
    for (const url of ld.image) expect(url).toMatch(/^https?:\/\//);
  });

  it("Kiswahili lists link to the Kiswahili product pages", () => {
    const ld = itemListLd(products.slice(0, 1), (path) => `/sw${path}`) as { itemListElement: { url: string }[] };
    expect(new URL(ld.itemListElement[0]!.url).pathname).toMatch(/^\/sw\//);
  });

  it("reads opening hours, leaving out closed days and text it can't read", () => {
    expect(openingHoursLd([{ days: "Mon–Fri", hours: "08:30–18:30" }, { days: "Sat", hours: "9:00-16:00" }, { days: "Sun", hours: "Closed" }, { days: "Holidays", hours: "10:00–12:00" }])).toEqual([
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], opens: "08:30", closes: "18:30" },
      { "@type": "OpeningHoursSpecification", dayOfWeek: ["Saturday"], opens: "09:00", closes: "16:00" },
    ]);
  });

  it("lists shops with an address and map pin as local businesses; not Xpress points, the warehouse or unset shops", () => {
    const stores = storesLd(parseLocationList(mockLocations)) as Json[];
    expect(stores).toHaveLength(1);
    expect(stores[0]).toMatchObject({ "@type": "ComputerStore", address: { addressCountry: "KE" } });
    const unset = { id: "shop", name: "Deed shop", kind: "shop" as const, address: "Nairobi", town: "Nairobi", lat: 0, lng: 0, hours: [] };
    const warehouse = { ...unset, id: "warehouse", name: "Deed warehouse", address: "Godown 4", lat: -1.3, lng: 36.8 };
    expect(storesLd([unset, warehouse])).toEqual([]);
  });
});

describe("icon sprite", () => {
  it("holds every icon once and is addressed by its content", () => {
    expect(ICON_SPRITE).toContain('<symbol id="arrow-right"');
    expect(ICON_SPRITE_URL).toMatch(/^\/icons\.svg\?v=[0-9a-f]{10}$/);
  });
});
