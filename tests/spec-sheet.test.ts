import { describe, expect, it } from "vitest";

import { descriptionPoints, specSheet } from "@/lib/spec-sheet";

const omen =
  "HP OMEN Gaming Laptop 16-am0073dx with Intel Core Ultra 7 255H up to 5.1GHz, 16GB DDR5-5600 RAM, 1TB PCIe Gen4 NVMe M.2 SSD, 16-inch 2K (1920 x 1200) IPS anti-glare display (60-144 Hz, 300 nits), NVIDIA GeForce RTX 5060 Laptop GPU (8GB GDDR7), 1 USB-C 10Gbps (Power Delivery, DisplayPort 1.4), 1 USB-A 10Gbps, 2 USB-A 5Gbps, HDMI 2.1, RJ-45, headphone/microphone combo, Shadow Black finish, and 1-year warranty.";

describe("product spec sheet", () => {
  it("splits a description at top-level commas only", () => {
    const p = descriptionPoints(omen);
    expect(p).toContain("16-inch 2K (1920 x 1200) IPS anti-glare display (60-144 Hz, 300 nits)");
    expect(p).toContain("1 USB-C 10Gbps (Power Delivery, DisplayPort 1.4)");
    expect(p.at(-1)).toBe("1-year warranty");
  });

  it("reads key specs from the description when the ERP has no structured ones", () => {
    const s = specSheet({ specs: [], description: omen });
    expect(s.key.map((k) => [k.label, k.value])).toEqual([
      ["Processor", "Intel Core Ultra 7 255H up to 5.1GHz"],
      ["Memory", "16GB DDR5-5600 RAM"],
      ["Storage", "1TB PCIe Gen4 NVMe M.2 SSD"],
      ["Display", "16-inch 2K (1920 x 1200) IPS anti-glare display (60-144 Hz, 300 nits)"],
      ["Graphics", "NVIDIA GeForce RTX 5060 Laptop GPU (8GB GDDR7)"],
    ]);
    expect(s.features).toEqual(["1 USB-C 10Gbps (Power Delivery, DisplayPort 1.4)", "1 USB-A 10Gbps", "2 USB-A 5Gbps", "HDMI 2.1", "RJ-45", "Headphone/microphone combo", "Shadow Black finish"]);
  });

  it("prefers the ERP's structured specs and keeps the rest for below", () => {
    const s = specSheet({
      specs: [
        { label: "Processor", value: "Core i5-8350U" },
        { label: "Memory", value: "16 GB" },
        { label: "Battery", value: "3-cell" },
        { label: "Warranty", value: "6 months" },
      ],
      description: "Tested, 14-inch Full HD screen, backlit keyboard",
    });
    expect(s.key).toEqual([
      { kind: "processor", label: "Processor", value: "Core i5-8350U" },
      { kind: "memory", label: "Memory", value: "16 GB" },
      { kind: "display", label: "Display", value: "14-inch Full HD screen" },
    ]);
    expect(s.more).toEqual([{ label: "Battery", value: "3-cell" }]);
    expect(s.features).toEqual(["Backlit keyboard"]);
  });

  it("leaves a one-sentence prose description out of the spec sheet", () => {
    const s = specSheet({ specs: [{ label: "Memory", value: "8 GB" }], description: "Quick business laptop with a full day of battery for most work." });
    expect(s.key).toEqual([{ kind: "memory", label: "Memory", value: "8 GB" }]);
    expect(s.features).toEqual([]);
  });

  it("reads a dash-separated description and doesn't repeat it as prose", () => {
    const s = specSheet({
      name: "HP OmniBook X Flip NGAI 16-as0023dx — Core Ultra 7, 16 GB, 1 TB",
      specs: [
        { label: "Processor", value: "Intel Core Ultra 7 256V" },
        { label: "Memory", value: "16 GB" },
        { label: "Storage", value: "1 TB SSD" },
        { label: "Display", value: '16"' },
      ],
      description: 'HP OmniBook X FlipNGAI 16-as0023dx - Intel Core Ultra 7 256V -16GB RAM - 1TB SSD - 16"',
    });
    expect(descriptionPoints('HP OmniBook X 16-as0023dx - Intel Core Ultra 7 256V -16GB RAM - 1TB SSD')).toEqual(["HP OmniBook X 16-as0023dx", "Intel Core Ultra 7 256V", "16GB RAM", "1TB SSD"]);
    expect(s.features).toEqual([]);
    expect(s.about).toBeNull();
  });

  it("keeps a prose description as prose, even with commas", () => {
    const description = 'A new, sealed 15.6" laptop with a 12th Gen Core i5. Manufacturer warranty, with claims handled by Deed.';
    const s = specSheet({ name: "HP 250 G9", specs: [{ label: "Memory", value: "8 GB" }], description });
    expect(s.features).toEqual([]);
    expect(s.about).toBe(description);
  });
});
