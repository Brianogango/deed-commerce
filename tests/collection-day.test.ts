import { describe, expect, it } from "vitest";

import { collectionAt, needsMove } from "@/lib/collection";
import type { Product } from "@/lib/erp/types";
import { collectLine, hoursOn, isOpenNow, nextCollection, openLine, pointLine, readyLine, storeHolidays, todayLine } from "@/lib/hours";

// The ERP's collection points (E-commerce → Settings) write "8:30–18:30"; Xpress agents type "8am–7pm".
const shop = [{ days: "Mon–Fri", hours: "08:30–18:30" }, { days: "Sat", hours: "09:00–16:00" }, { days: "Sun", hours: "Closed" }];
const agent = [{ days: "Mon–Sat", hours: "8am–7pm" }, { days: "Sun", hours: "10am-4pm" }];
const at = (iso: string) => new Date(`${iso}+03:00`);
const SUNDAY = at("2026-12-13T12:00:00");

describe("opening hours as the ERP writes them", () => {
  it("reads 24-hour and am/pm times", () => {
    expect(hoursOn(shop, 1)).toEqual({ open: 510, close: 1110 });
    expect(hoursOn(agent, 1)).toEqual({ open: 480, close: 1140 });
    expect(hoursOn(agent, 0)).toEqual({ open: 600, close: 960 });
    expect(hoursOn([{ days: "Daily", hours: "9 to 5" }], 3)).toEqual({ open: 540, close: 1020 });
    expect(hoursOn([{ days: "Open", hours: "8–7pm" }], 3)).toEqual({ open: 480, close: 1140 });
    expect(hoursOn([{ days: "Weekdays", hours: "8:30 am – 6:30 pm" }], 6)).toBeNull();
    expect(hoursOn([{ days: "Mon, Wed & Fri", hours: "9am–5pm" }], 3)).toEqual({ open: 540, close: 1020 });
  });

  it("an Xpress point with am/pm hours is open in the day (it used to read as always closed)", () => {
    expect(isOpenNow(agent, at("2026-12-14T11:00:00"))).toBe(true);
    expect(todayLine(agent, at("2026-12-14T11:00:00"))).toBe("Open today 08:00–19:00");
  });

  it("closes on a public holiday unless a row says otherwise", () => {
    expect(hoursOn(shop, 5, true)).toBeNull();
    expect(hoursOn([...shop, { days: "Public holidays", hours: "10:00–14:00" }], 5, true)).toEqual({ open: 600, close: 840 });
    expect(hoursOn([{ days: "Sun & public holidays", hours: "Closed" }, { days: "Mon–Sat", hours: "9–5" }], 2)).toEqual({ open: 540, close: 1020 });
  });
});

describe("the collection day", () => {
  it("on a closed Sunday: ready Monday at opening, not 'today' and not gone", () => {
    const c = nextCollection(shop, { now: SUNDAY });
    expect(c).toMatchObject({ offset: 1, ymd: "2026-12-14", from: 510 });
    expect(collectLine(c)).toBe("Collect tomorrow from 08:30");
    expect(pointLine(shop, c, "en", SUNDAY)).toBe("Closed today · Ready tomorrow from 08:30");
    expect(pointLine(shop, c, "sw", SUNDAY)).toBe("Imefungwa leo · Tayari kesho kuanzia 08:30");
  });

  it("after Saturday's cut-off: Monday, by name", () => {
    const c = nextCollection(shop, { now: at("2026-12-12T15:30:00"), cutoffMins: 60 });
    expect(collectLine(c)).toBe("Collect Monday from 08:30");
    expect(collectLine(c, "sw")).toBe("Chukua Jumatatu kuanzia 08:30");
  });

  it("open now and before the cut-off: today", () => {
    expect(collectLine(nextCollection(shop, { now: at("2026-12-14T11:00:00") }))).toBe("Collect today");
    expect(collectLine(nextCollection(shop, { now: at("2026-12-14T07:30:00") }))).toBe("Collect today from 08:30");
  });

  it("skips public holidays: Christmas Eve after the cut-off is ready on the 28th", () => {
    const holidays = storeHolidays("", at("2026-12-01T09:00:00"));
    expect(holidays).toContain("2026-12-25");
    expect(holidays).toContain("2026-12-26");
    const c = nextCollection(shop, { now: at("2026-12-24T18:00:00"), holidays });
    expect(c?.ymd).toBe("2026-12-28");
    expect(readyLine(c)).toBe("Ready Monday from 08:30");
    expect(storeHolidays("none")).toEqual([]);
    expect(storeHolidays("2027-04-02", at("2026-12-01T09:00:00"))).toContain("2027-04-02");
  });

  it("unknown hours make no promise", () => {
    expect(nextCollection([], { now: SUNDAY })).toBeNull();
    expect(collectLine(null)).toBe("Ready to collect");
  });

  it("a closed Xpress point says when it opens", () => {
    const kasarani = [{ days: "Mon–Sat", hours: "07:30–21:00" }, { days: "Sun", hours: "Closed" }];
    expect(openLine(kasarani, "en", SUNDAY)).toBe("Closed today · Opens tomorrow from 07:30");
    expect(openLine(agent, "en", SUNDAY)).toBe("Open today 10:00–16:00");
  });
});

describe("where the stock is", () => {
  const product = { mode: "new_stocked", stock: [{ locationId: "warehouse", locationName: "Deed warehouse", quantity: 4 }] } as unknown as Product;
  const monday = at("2026-12-14T10:00:00");

  it("stock at the other location is moved overnight", () => {
    expect(needsMove([{ product, quantity: 1 }], "shop")).toBe(true);
    expect(needsMove([{ product, quantity: 1 }], "warehouse")).toBe(false);
    expect(collectionAt({ id: "warehouse", hours: shop }, [{ product, quantity: 1 }], 0, { now: monday })?.offset).toBe(0);
    expect(collectionAt({ id: "shop", hours: shop }, [{ product, quantity: 1 }], 0, { now: monday })?.offset).toBe(1);
  });

  it("an upgrade takes a day", () => {
    expect(collectionAt({ id: "warehouse", hours: shop }, [{ product, quantity: 1 }], 1, { now: monday })?.offset).toBe(1);
  });
});

describe("GET /locations", () => {
  it("a half-filled point is skipped, not the whole list", async () => {
    const { parseLocationList } = await import("@/lib/erp/parse");
    const good = { id: "shop", name: "Deed shop", kind: "shop", address: "Moi Avenue", town: "Nairobi", lat: -1.28, lng: 36.82, hours: shop };
    const list = parseLocationList([good, { ...good, id: "xp-1", kind: "xpress", town: "" }]);
    expect(list.map((l) => l.id)).toEqual(["shop"]);
  });
});
