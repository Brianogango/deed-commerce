import { describe, expect, it } from "vitest";

import { kindOf } from "@/lib/kinds";

const check = (categorySlug: string, rows: [string, string | undefined][]) => {
  for (const [name, kind] of rows) expect([name, kindOf({ name, categorySlug })]).toEqual([name, kind]);
};

describe("the type of item, read from its name", () => {
  it("tells UPS types apart, and their batteries", () => check("power-backup-solutions", [
    ["EVI 10000VA / 10000W Rack Mount Online Single Phase UPS - Online double conversion", "Online UPS"],
    ["EVI 3000VA / 1800W Line Interactive UPS - LCD Display, Monitoring & Control Software, 2x9Ah battery", "Line-interactive UPS"],
    ["EVI UPS Battery Expansion module for 10-30kVA 3:3 Phase UPS (80x9Ah Batteries)", "UPS batteries & add-ons"],
    ["MECER - 3000 WPRU RACK MOUNT UPS 2700W", "Rack-mount UPS"],
    ["EVI Power Uninterrupted Power Supply - 3000VA - EP", "Backup UPS"],
  ]));

  it("sorts networking", () => check("networking", [
    ["TP-Link AX3000 Wall Plate Wi-Fi 6 Access Point - TL-EAP655-WALL", "Access points"],
    ["TP-Link 5-Port 10/100/1000Mbps Gigabit Desktop Network Switch - TL-SG1005D", "Switches & PoE"],
    ["TP-Link PoE Injector - TL-POE150S", "Switches & PoE"],
    ["TP-Link AC600 Wireless Dual Band Wi-Fi 5 PCI Express Adapter -TL-ARCHER T2E", "Wi-Fi & network adapters"],
    ["TP-Link AC750 Wireless Wi-Fi 5 Router - TL-ARCHER C24", "Routers & gateways"],
    ["TP-Link AC1750 Mesh Wireless N Wall Plugged Range Extender - TL-RE450", "Range extenders"],
    ["Dahua HDCVI Camera - DH-HAC-HDW1500CLQP-IL-A", "CCTV & security cameras"],
    ["TP-Link Tapo Pan/Tilt Home Security Wi-Fi Camera - TL-TAPO C210", "CCTV & security cameras"],
    ["8CHannel 1HDD Compact 1U NETWORK VIDEO RECORDER (DHI-NVR1108HS-8P-S3/H(V2.0))", "CCTV recorders"],
    ["4u Data Cabinet", "Cabinets & patch panels"],
    ["Cat6 Ethernet Patch Cable - 1m", "Network cables"],
    ["Starlink Standard Kit Gen 3", "Satellite internet"],
  ]));

  it("sorts printers and what they use", () => {
    check("printers", [
      ["Epson L1300 Printer - A3+ Colour Inkjet Ink Tank", "Ink tank printers"],
      ["HP LaserJet Tank MFP 2602sdw Printer", "Laser printers"],
      ["HP ScanJet Pro 3600 f1 Flatbed & Sheet-feed Scanner", "Scanners"],
      ["XPrinter XP-Q80A 80mm Usb+Lan Thermal Receipt Printer", "Receipt & label printers"],
      ["HP Smart Tank 580 All-in-One Printer, Print, Scan, Copy", "Ink tank printers"],
    ]);
    check("printer-consumables", [
      ["HP 106A Black Original LaserJet Toner Cartridge - W1106A", "Toner"],
      ["HP 19A Original LaserJet Imaging Drum - CF219A", "Drums & maintenance"],
      ["Epson 103 Ink Bottle - Black", "Ink bottles"],
      ["HP 938 Original Ink Cartridge- Black", "Ink cartridges"],
    ]);
  });

  it("sorts computers and monitors", () => {
    check("desktops", [
      ["Lenovo ThinkCentre M920q Tiny - 8th Gen Intel Core i5, 8GB RAM, 500GB HDD", "Mini PCs"],
      ["HP Pro Tower 290 G9 Desktop PC, Intel Core i5 14500, 8GB DDR4", "Tower PCs"],
      ["Dell OptiPlex 3060 - 8th Gen Intel Core i5", "Office desktops"],
    ]);
    check("monitors", [
      ["HP ProOne 400 G3 All-in-One Core i5 6th GEN RAM 8GB 256GB SSD", "All-in-one PCs"],
      ["Dell 19 Monitor - 47cm(18.5\") Black - (E1916Hef)", "22-inch & smaller"],
      ["Dell Pro 27 FHD Monitor - E2725HM, Black Color", "27-inch & larger"],
      ["Hp 24\" Monitor", "24-inch monitors"],
      ["Samsung Odyssey G9 49 Inch Curved Monitor", "Gaming & curved monitors"],
      ["HKC 2212 Monitor", undefined],
    ]);
    check("new-laptops", [["HP ProBook 440 G11 AI PC, Intel Core Ultra 7 155H", "Business laptops"], ["HP 15-fd0662nia, Intel Core 5", undefined]]);
  });

  it("sorts accessories and parts", () => check("accessories", [
    ["HP 330 Wireless Keyboard Only (English) - 2V9E6A", "Keyboards"],
    ["Hp EliteBook 840 G5 / 745 G5 / 840 G6 - Backlight Keyboard", "Laptop keyboards"],
    ["Logitech MK120 Wired Keyboard and Mouse Combo", "Keyboard & mouse sets"],
    ["UGREEN Mouse Pad - CY016", "Mouse pads & wrist rests"],
    ["Logitech M185 Wireless Mouse", "Mice"],
    ["Hp EliteBook 840 G5 / 830 G5 Original Battery - SS03", "Laptop batteries"],
    ["UGREEN 20000mAh 20W Two-way Fast Charging Power Bank", "Power banks"],
    ["HP 65W Blue Pin Laptop Charger - 4.5 x 3.0 mm Genuine Replacement", "Chargers & power adapters"],
    ["Lenovo 65W USB Adapter", "Chargers & power adapters"],
    ["Apple USB-C to MagSafe 3 Cable", "USB & data cables"],
    ["UGREEN 9-in-1 USB-C Multifunction Adapter - CM498 USB-C to USB 3.0 + 4K HDMI + RJ45 Gigabit Ethernet", "Docks & hubs"],
    ["Ugreen USB 3.0 Gigabit Ethernet Adapter", "Wi-Fi & network adapters"],
    ["UGREEN 38-in-1 Aluminium Alloy Screwdriver Set - CM372", "Tools & cleaning"],
    ["UGREEN M.2 NVMe SSD Enclosure - CM578", "Drive enclosures"],
    ["Vention Nylon Braided HDMI Cable 3M Black Metal Type", "Display cables & adapters"],
    ["8GB DDR4 SODIMM Laptop RAM - 2666MHz", "RAM"],
    ["Samsung S24 Screen Protector", "Phone covers & protectors"],
    ["Samsung Galaxy A36 5G (8GB/256GB)", "Phones"],
    ["HP EliteBook 820 G3 12.5'' Screen", "Laptop screens"],
    ["Bubble Wrap", undefined],
  ]));
});
