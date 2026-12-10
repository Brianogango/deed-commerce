import { describe, expect, it } from "vitest";

import { DEPARTMENT_PHOTOS, departmentPhoto } from "@/lib/home-photos";

describe("home category photos", () => {
  it("uses the photo for a known slug", () => {
    expect(departmentPhoto("laptops", "Laptops")).toBe(DEPARTMENT_PHOTOS.laptops);
  });
  it("matches the ERP's own department names by keyword", () => {
    expect(departmentPhoto("computers", "Computers & laptops")).toBe(DEPARTMENT_PHOTOS.laptops);
    expect(departmentPhoto("security", "Security cameras")).toBe(DEPARTMENT_PHOTOS["cctv-security"]);
    expect(departmentPhoto("printing", "Printing")).toBe(DEPARTMENT_PHOTOS["printers-scanners"]);
    expect(departmentPhoto("wifi-routers", "Wi-Fi & routers")).toBe(DEPARTMENT_PHOTOS.networking);
    expect(departmentPhoto("thinkpad", "ThinkPad laptops")).toBe(DEPARTMENT_PHOTOS.laptops);
    expect(departmentPhoto("monitors", "Monitors")).toBe(DEPARTMENT_PHOTOS["desktops-monitors"]);
    expect(departmentPhoto("accessories", "Accessories")).toBe(DEPARTMENT_PHOTOS["parts-accessories"]);
    expect(departmentPhoto("ups-power-backups", "UPS & power backups")).toBe(DEPARTMENT_PHOTOS.power);
    expect(departmentPhoto("repairs", "Repairs & support")).toBe(DEPARTMENT_PHOTOS["it-services"]);
  });
  it("returns nothing for a department it can't place, so the tile falls back", () => {
    expect(departmentPhoto("furniture", "Furniture")).toBeUndefined();
  });
});
