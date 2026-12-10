/**
 * Sample catalogue used when ERP_BASE_URL is not set (local development and
 * design reviews). It is written in the ERP's wire format, so it goes through
 * the same parsers as live data. Locations and people are placeholders, not
 * real Deed records. The site shows a "Sample catalogue" strip in this mode.
 */

const HOUR = 3600_000;
const DAY = 24 * HOUR;

/** Dates are relative to start-up so the sample campaign is always running. */
const now = Date.now();
const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();

const blackNovember = (dealPrice: number, referencePrice: number) => ({
  campaignId: "black-november-2026",
  campaignName: "Black November",
  dealPrice,
  referencePrice,
  startsAt: iso(-12 * DAY),
  endsAt: iso(2 * DAY + 14 * HOUR),
});

const SHOP = { locationId: "loc-shop", locationName: "Sample shop, Nairobi CBD" };
const WAREHOUSE = { locationId: "loc-warehouse", locationName: "Warehouse, Industrial Area" };

const DEED_RENEWED_WARRANTY = { months: 6, provider: "deed", terms: "Deed workshop repairs or replaces at no charge." };

const LAPTOP_CHECKS = [
  "Keyboard", "Screen", "Ports", "Webcam", "Wi-Fi", "Speakers", "Touchpad", "Charger", "Bluetooth",
  "Hinges", "Microphone", "BIOS clean", "Fans and temperature", "Battery cycle count", "Storage SMART",
  "Memory test", "CPU stress test", "Display backlight", "Dead pixels", "USB-C charging", "HDMI out",
  "Headphone jack", "Fingerprint reader", "Ethernet", "Card reader", "Lid sensor", "Keyboard backlight",
  "Windows activation", "Drivers updated", "Data wiped", "Case cleaned", "Screws complete",
].map((name) => ({ name, passed: true }));

function checks(failed: string[] = []) {
  return LAPTOP_CHECKS.map((c) => ({ ...c, passed: !failed.includes(c.name) }));
}

/** Price of each part over the smallest option; a delta is the difference from the fitted part. */
const MEMORY_PRICE: Record<number, number> = { 8: 0, 16: 3000, 32: 9500 };
const STORAGE_PRICE: Record<number, number> = { 256: 0, 512: 2000, 1024: 5500 };

function laptopUpgrades(memGb: number, storageGb: number) {
  const memory = [8, 16, 32].map((gb) => ({
    id: `mem-${gb}`,
    label: `${gb} GB`,
    priceDelta: MEMORY_PRICE[gb]! - MEMORY_PRICE[memGb]!,
    included: gb === memGb,
  }));
  const storage = [256, 512, 1024].map((gb) => ({
    id: `ssd-${gb}`,
    label: gb === 1024 ? "1 TB" : `${gb} GB`,
    priceDelta: STORAGE_PRICE[gb]! - STORAGE_PRICE[storageGb]!,
    included: gb === storageGb,
  }));
  return [
    { id: "memory", label: "Memory", kind: "part", options: memory },
    { id: "storage", label: "Storage", kind: "part", options: storage },
  ];
}

/** Sample Deed Care+ plans, priced as a share of the laptop's price (the ERP sets the real prices). */
function deedCare(price: number) {
  const pct = (n: number) => Math.round((price * n) / 1000) * 10;
  return {
    id: "care",
    label: "Deed Care+",
    kind: "care",
    options: [
      { id: "care-none", label: "None", priceDelta: 0, included: true, months: 6, detail: "The standard 6-month Deed warranty." },
      { id: "care-essential", label: "Essential", priceDelta: pct(6), included: false, months: 18, detail: "+12 months of cover · priority repair at our Nairobi workshop." },
      { id: "care-plus", label: "Plus", priceDelta: pct(10), included: false, months: 30, detail: "+24 months · free yearly service and cleaning · loan laptop during repairs, when available." },
      { id: "care-starter", label: "Starter Bundle", priceDelta: pct(9), included: false, months: 18, detail: "+12 months of cover · laptop bag, wireless mouse, screen protector and cleaning kit." },
    ],
  };
}

/** Accessories suggested with every renewed laptop ("Add to your order"). */
const LAPTOP_ADD_ONS = ["p-sleeve-14", "p-logitech-m185", "p-ugreen-p3"];

/** Sample illustrations (not photos) so galleries and cards render as designed. Real ERP photos replace them. */
function sampleLaptopImages(finish: "dark" | "silver" | "navy") {
  const lid = finish === "silver" ? "silver" : "dark";
  return [
    { url: `/sample/laptop-${finish}.svg`, alt: "Front", width: 1000, height: 800 },
    { url: `/sample/lid-${lid}.svg`, alt: "Lid", width: 1000, height: 800 },
  ];
}

interface RenewedInput {
  id: string;
  slug: string;
  name: string;
  brand: string;
  brandSlug: string;
  processor: string;
  memGb: number;
  storageGb: number;
  screen: string;
  grade: "A" | "B" | "C";
  serial: string;
  price: number;
  deal?: number;
  battery: number;
  runtime: number;
  ssd: number;
  cosmetic: string;
  available?: boolean;
  rating?: { average: number; count: number };
  description: string;
  os?: string;
  testedDaysAgo?: number;
  finish?: "dark" | "silver" | "navy";
}

function renewed(p: RenewedInput) {
  const storage = p.storageGb === 1024 ? "1 TB" : `${p.storageGb} GB`;
  return {
    id: p.id,
    slug: p.slug,
    mode: "deed_renewed",
    name: `${p.name} — ${p.processor}, ${p.memGb} GB, ${storage}`,
    brand: p.brand,
    brandSlug: p.brandSlug,
    departmentSlug: "laptops",
    categorySlug: "renewed-laptops",
    categoryName: "Renewed laptops",
    description: p.description,
    keySpecs: [`${p.screen}`, `Battery ${p.battery}%`],
    attributes: {
      condition: `Renewed · Grade ${p.grade}`,
      processor: p.processor.replace(/ \d+(th|st|nd|rd) Gen/, ""),
      memory: `${p.memGb} GB`,
      storage,
    },
    specs: [
      { label: "Processor", value: p.processor },
      { label: "Memory", value: `${p.memGb} GB` },
      { label: "Storage", value: `${storage} SSD` },
      { label: "Screen", value: p.screen },
      { label: "Operating system", value: p.os ?? "Windows 11 Pro" },
    ],
    inTheBox: [
      { title: "Laptop", detail: "This exact unit, cleaned and tested" },
      { title: "Charger", detail: "Original-spec charger, tested" },
    ],
    price: p.price,
    campaign: p.deal ? blackNovember(p.deal, p.price) : undefined,
    stock: [],
    unit: {
      unitId: `unit-${p.id}`,
      passport: {
        serialMasked: `••${p.serial}`,
        grade: p.grade,
        testedAt: iso(-(p.testedDaysAgo ?? 5) * DAY),
        technician: "T. Mwangi",
        batteryHealthPct: p.battery,
        batteryRuntimeMinutes: p.runtime,
        storageHealthPct: p.ssd,
        cosmeticNotes: p.cosmetic,
        checks: checks(),
      },
      ...SHOP,
      available: p.available ?? true,
      upgrades: [...laptopUpgrades(p.memGb, p.storageGb), deedCare(p.deal ?? p.price)],
      upgradeReadyDays: 1,
    },
    warranty: DEED_RENEWED_WARRANTY,
    images: sampleLaptopImages(p.finish ?? (p.brand === "HP" ? "silver" : "dark")),
    rating: p.rating,
    worksWith: ["p-kingston-16gb", "p-samsung-870-1tb"],
    addOnIds: LAPTOP_ADD_ONS,
    updatedAt: iso(-2 * HOUR),
  };
}

interface NewInput {
  id: string;
  slug: string;
  name: string;
  brand: string;
  brandSlug: string;
  departmentSlug: string;
  categorySlug: string;
  categoryName: string;
  price: number;
  deal?: number;
  shop: number;
  warehouse: number;
  warrantyMonths: number;
  keySpecs: string[];
  attributes: Record<string, string>;
  specs: [string, string][];
  inTheBox?: [string, string][];
  description: string;
  rating?: { average: number; count: number };
  worksWith?: string[];
  vendorOption?: { price: number; min: number; max: number };
  images?: { url: string; alt: string; width: number; height: number }[];
}

function stocked(p: NewInput) {
  return {
    id: p.id,
    slug: p.slug,
    mode: "new_stocked",
    name: p.name,
    brand: p.brand,
    brandSlug: p.brandSlug,
    departmentSlug: p.departmentSlug,
    categorySlug: p.categorySlug,
    categoryName: p.categoryName,
    description: p.description,
    keySpecs: p.keySpecs,
    attributes: { condition: "New · sealed", ...p.attributes },
    specs: p.specs.map(([label, value]) => ({ label, value })),
    inTheBox: (p.inTheBox ?? []).map(([title, detail]) => ({ title, detail })),
    price: p.price,
    campaign: p.deal ? blackNovember(p.deal, p.price) : undefined,
    stock: [
      { ...SHOP, quantity: p.shop },
      { ...WAREHOUSE, quantity: p.warehouse },
    ],
    vendorOption: p.vendorOption
      ? {
          price: p.vendorOption.price,
          leadTimeDaysMin: p.vendorOption.min,
          leadTimeDaysMax: p.vendorOption.max,
          warranty: { months: p.warrantyMonths, provider: "manufacturer", providerName: p.brand },
          orderable: true,
        }
      : undefined,
    warranty: { months: p.warrantyMonths, provider: "manufacturer", providerName: p.brand },
    images: p.images ?? [],
    rating: p.rating,
    worksWith: p.worksWith ?? [],
    addOnIds: [],
    updatedAt: iso(-3 * HOUR),
  };
}

const sampleProducts: unknown[] = [
  renewed({
    id: "r-845g7-3a9", slug: "hp-elitebook-845-g7-ryzen-5-16gb-512gb-3a9", name: "HP EliteBook 845 G7",
    brand: "HP", brandSlug: "hp", processor: "Ryzen 5 Pro", memGb: 16, storageGb: 512, screen: '14" Full HD',
    grade: "A", serial: "3A9", price: 41000, deal: 35000, battery: 89, runtime: 265, ssd: 97,
    cosmetic: "Like new · one faint mark on the palm rest", rating: { average: 4.8, count: 64 },
    description: "AMD Ryzen 5 Pro 4650U, 14\" Full HD, Windows 11 Pro. A light, quick business laptop with a full day of battery for most work.",
  }),
  renewed({
    id: "r-t480-7f2", slug: "lenovo-thinkpad-t480-core-i5-16gb-512gb-7f2", name: "Lenovo ThinkPad T480",
    brand: "Lenovo", brandSlug: "lenovo", processor: "Core i5 8th Gen", memGb: 16, storageGb: 512, screen: '14" Full HD',
    grade: "A", serial: "7F2", price: 37500, deal: 33750, battery: 91, runtime: 290, ssd: 98,
    cosmetic: "Like new · one faint mark on the lid", rating: { average: 4.9, count: 212 }, testedDaysAgo: 5,
    description: "8th Gen Intel Core i5, 14\" Full HD, Windows 11 Pro. The keyboard people keep their ThinkPads for, with a swappable battery and plenty of ports.",
  }),
  renewed({
    id: "r-t480-k21", slug: "lenovo-thinkpad-t480-core-i5-8gb-256gb-k21", name: "Lenovo ThinkPad T480",
    brand: "Lenovo", brandSlug: "lenovo", processor: "Core i5 8th Gen", memGb: 8, storageGb: 256, screen: '14" HD',
    grade: "B", serial: "K21", price: 33200, finish: "navy", deal: 29900, battery: 84, runtime: 230, ssd: 95,
    cosmetic: "Light marks on the lid and base · screen clean", rating: { average: 4.7, count: 38 },
    description: "8th Gen Intel Core i5 with 8 GB and a 256 GB SSD. A dependable everyday laptop at a lower price for light marks.",
  }),
  renewed({
    id: "r-830g8-9qd", slug: "hp-elitebook-830-g8-core-i5-16gb-512gb-9qd", name: "HP EliteBook 830 G8",
    brand: "HP", brandSlug: "hp", processor: "Core i5 11th Gen", memGb: 16, storageGb: 512, screen: '13.3" Full HD',
    grade: "A", serial: "9QD", price: 47500, deal: 42000, battery: 93, runtime: 330, ssd: 99,
    cosmetic: "Like new", rating: { average: 4.7, count: 38 }, testedDaysAgo: 2,
    description: "11th Gen Intel Core i5, 13.3\" Full HD, Windows 11 Pro. Small enough for any bag, fast enough for a working day of tabs and calls.",
  }),
  renewed({
    id: "r-7490-2lm", slug: "dell-latitude-7490-core-i7-16gb-512gb-2lm", name: "Dell Latitude 7490",
    brand: "Dell", brandSlug: "dell", processor: "Core i7 8th Gen", memGb: 16, storageGb: 512, screen: '14" Full HD',
    grade: "B", serial: "2LM", price: 36500, battery: 82, runtime: 220, ssd: 96,
    cosmetic: "Light shine on two keys · small scuff on the base", rating: { average: 4.6, count: 51 },
    description: "8th Gen Intel Core i7, 14\" Full HD. Core i7 power for spreadsheets, design software and many browser tabs.",
  }),
  renewed({
    id: "r-5490-c04", slug: "dell-latitude-5490-core-i5-8gb-256gb-c04", name: "Dell Latitude 5490",
    brand: "Dell", brandSlug: "dell", processor: "Core i5 8th Gen", memGb: 8, storageGb: 256, screen: '14" HD',
    grade: "B", serial: "C04", price: 28900, battery: 80, runtime: 200, ssd: 94,
    cosmetic: "Visible scuffs on the lid · screen clean",
    description: "8th Gen Intel Core i5, 14\". A sturdy, affordable laptop for school and office work.",
  }),
  renewed({
    id: "r-t14g1-x8p", slug: "lenovo-thinkpad-t14-gen-1-core-i5-16gb-512gb-x8p", name: "Lenovo ThinkPad T14 Gen 1",
    brand: "Lenovo", brandSlug: "lenovo", processor: "Core i5 10th Gen", memGb: 16, storageGb: 512, screen: '14" Full HD',
    grade: "A", serial: "X8P", price: 45900, finish: "navy", battery: 90, runtime: 300, ssd: 98, available: false,
    cosmetic: "Like new",
    description: "10th Gen Intel Core i5, 14\" Full HD, Windows 11 Pro.",
  }),
  stocked({
    id: "p-hp-250-g9", slug: "hp-250-g9-core-i5-12th-gen-8gb-512gb", name: "HP 250 G9 — Core i5 12th Gen, 8 GB, 512 GB",
    brand: "HP", brandSlug: "hp", departmentSlug: "laptops", categorySlug: "new-laptops", categoryName: "New laptops",
    price: 39500, shop: 4, warehouse: 5, warrantyMonths: 12,
    keySpecs: ['15.6" Full HD', "1-year warranty"],
    attributes: { processor: "Core i5", memory: "8 GB", storage: "512 GB" },
    specs: [["Processor", "Intel Core i5-1235U"], ["Memory", "8 GB DDR4"], ["Storage", "512 GB SSD"], ["Screen", '15.6" Full HD'], ["Operating system", "Windows 11 Home"]],
    inTheBox: [["Laptop", "HP 250 G9"], ["Charger", "45 W"], ["Documents", "Warranty card"]],
    description: "A new, sealed 15.6\" laptop with a 12th Gen Core i5. Manufacturer warranty, with claims handled by Deed.",
    images: sampleLaptopImages("silver"),
    rating: { average: 4.5, count: 19 },
  }),
  stocked({
    id: "p-epson-l3250", slug: "epson-ecotank-l3250", name: "Epson EcoTank L3250 ink tank printer, Wi-Fi",
    brand: "Epson", brandSlug: "epson", departmentSlug: "printers-scanners", categorySlug: "printers", categoryName: "Printers",
    price: 24500, shop: 3, warehouse: 4, warrantyMonths: 12,
    keySpecs: ["Print, scan, copy", "Wi-Fi"],
    attributes: { "print type": "Ink tank", functions: "Print, scan, copy" },
    specs: [["Functions", "Print, scan, copy"], ["Connection", "Wi-Fi, Wi-Fi Direct, USB"], ["Print speed", "10 pages a minute (black)"], ["Ink yield", "4,500 black pages per bottle"]],
    inTheBox: [["Printer", "EcoTank L3250"], ["Ink", "4 bottles: black, cyan, magenta, yellow"], ["Cables", "Power and USB"], ["Setup", "Free Wi-Fi setup at collection"]],
    description: "A colour ink tank printer for home and small office: very low cost per page, wireless printing from phones and laptops.",
    worksWith: ["p-epson-103-black"],
    vendorOption: { price: 23900, min: 3, max: 5 },
  }),
  stocked({
    id: "p-epson-103-black", slug: "epson-103-black-ink-bottle", name: "Epson 103 black ink bottle, 65 ml",
    brand: "Epson", brandSlug: "epson", departmentSlug: "printers-scanners", categorySlug: "toner-and-ink", categoryName: "Toner and ink",
    price: 1200, shop: 30, warehouse: 60, warrantyMonths: 0,
    keySpecs: ["About 4,500 pages", "EcoTank L-series"],
    attributes: { "print type": "Ink tank" },
    specs: [["Colour", "Black"], ["Volume", "65 ml"], ["Yield", "About 4,500 pages"]],
    description: "Genuine Epson 103 black ink for EcoTank L3250, L3210 and L5290.",
  }),
  stocked({
    id: "p-sleeve-14", slug: "deed-14-inch-laptop-sleeve", name: "Deed 14\" laptop sleeve",
    brand: "Deed", brandSlug: "deed", departmentSlug: "parts-accessories", categorySlug: "laptop-accessories", categoryName: "Laptop accessories",
    price: 1800, shop: 25, warehouse: 40, warrantyMonths: 0,
    keySpecs: ["Fits 13–14\" laptops", "Water-resistant"],
    attributes: { type: "Sleeve" },
    specs: [["Fits", "13–14\" laptops"], ["Material", "Water-resistant neoprene"]],
    description: "A slim, water-resistant sleeve for 13 and 14 inch laptops.",
  }),
  stocked({
    id: "p-logitech-m185", slug: "logitech-m185-wireless-mouse", name: "Logitech M185 wireless mouse",
    brand: "Logitech", brandSlug: "logitech", departmentSlug: "parts-accessories", categorySlug: "laptop-accessories", categoryName: "Laptop accessories",
    price: 900, shop: 30, warehouse: 50, warrantyMonths: 12,
    keySpecs: ["2.4 GHz USB receiver", "1-year battery"],
    attributes: { type: "Mouse" },
    specs: [["Connection", "2.4 GHz USB nano receiver"], ["Battery", "1 × AA, about 1 year"]],
    description: "A small, reliable wireless mouse with a plug-and-play USB receiver.",
  }),
  stocked({
    id: "p-ugreen-p3", slug: "ugreen-hitune-p3-wireless-earbuds-white", name: "UGREEN HiTune P3 wireless earbuds, white",
    brand: "UGREEN", brandSlug: "ugreen", departmentSlug: "parts-accessories", categorySlug: "laptop-accessories", categoryName: "Laptop accessories",
    price: 2000, shop: 12, warehouse: 20, warrantyMonths: 12,
    keySpecs: ["Bluetooth 5.3", "Up to 30 h with case"],
    attributes: { type: "Earbuds" },
    specs: [["Connection", "Bluetooth 5.3"], ["Battery", "Up to 30 hours with the case"]],
    description: "Light wireless earbuds for calls and online classes.",
  }),
  stocked({
    id: "p-tplink-ax55", slug: "tp-link-archer-ax55-wifi-6-router", name: "TP-Link Archer AX55 Wi-Fi 6 router",
    brand: "TP-Link", brandSlug: "tp-link", departmentSlug: "networking", categorySlug: "routers", categoryName: "Routers",
    price: 11500, shop: 6, warehouse: 6, warrantyMonths: 24,
    keySpecs: ["Wi-Fi 6, AX3000", "4 gigabit LAN ports"],
    attributes: { "wi-fi standard": "Wi-Fi 6", ports: "4 × gigabit LAN" },
    specs: [["Wi-Fi standard", "Wi-Fi 6 (802.11ax)"], ["Speed", "AX3000"], ["Ports", "1 × gigabit WAN, 4 × gigabit LAN"], ["Coverage", "A 3-bedroom home or small office"]],
    description: "Fast, stable Wi-Fi 6 for a home or small office, with enough ports for a desktop, printer and TV.",
    rating: { average: 4.6, count: 27 },
  }),
  stocked({
    id: "p-hik-4cam-kit", slug: "hikvision-4-camera-cctv-kit", name: "Hikvision 4-camera 1080p CCTV kit",
    brand: "Hikvision", brandSlug: "hikvision", departmentSlug: "cctv-security", categorySlug: "cctv-kits", categoryName: "Complete CCTV kits",
    price: 38000, deal: 34500, shop: 2, warehouse: 4, warrantyMonths: 12,
    keySpecs: ["4 cameras, 1080p", "1 TB recorder"],
    attributes: { cameras: "4", resolution: "1080p" },
    specs: [["Cameras", "4 × 2 MP turret, night vision 20 m"], ["Recorder", "4-channel DVR with 1 TB drive"], ["Viewing", "Hik-Connect app on your phone"]],
    inTheBox: [["Cameras", "4 turret cameras"], ["Recorder", "DVR with 1 TB drive"], ["Cables", "4 × 20 m cables and power supply"]],
    description: "Everything for a 4-camera system. Installation is a separate IT service; ask for a quote.",
  }),
  stocked({
    id: "p-dell-p2422h", slug: "dell-p2422h-24-inch-monitor", name: "Dell P2422H 24\" Full HD monitor",
    brand: "Dell", brandSlug: "dell", departmentSlug: "desktops-monitors", categorySlug: "monitors", categoryName: "Monitors",
    price: 27500, shop: 2, warehouse: 3, warrantyMonths: 36,
    keySpecs: ['24" IPS, Full HD', "Height adjustable"],
    attributes: { size: "24\"", panel: "IPS" },
    specs: [["Size", '23.8" IPS'], ["Resolution", "1920 × 1080"], ["Ports", "HDMI, DisplayPort, VGA, USB hub"], ["Stand", "Height, tilt, swivel, pivot"]],
    description: "A comfortable office monitor with a fully adjustable stand.",
    rating: { average: 4.8, count: 14 },
  }),
  stocked({
    id: "p-office-2024-hb", slug: "microsoft-office-home-business-2024", name: "Microsoft Office Home & Business 2024",
    brand: "Microsoft", brandSlug: "microsoft", departmentSlug: "software", categorySlug: "office", categoryName: "Office software",
    price: 38900, shop: 22, warehouse: 0, warrantyMonths: 0,
    keySpecs: ["1 PC or Mac", "One-time purchase"],
    attributes: { licence: "Perpetual, 1 device" },
    specs: [["Apps", "Word, Excel, PowerPoint, Outlook, OneNote"], ["Devices", "1 PC or Mac"], ["Licence", "Perpetual, for commercial use"]],
    description: "Licensed Office for one PC or Mac. Returnable only while unused and unactivated.",
  }),
  stocked({
    id: "p-kingston-16gb", slug: "kingston-16gb-ddr4-3200-sodimm", name: "Kingston 16 GB DDR4-3200 laptop memory",
    brand: "Kingston", brandSlug: "kingston", departmentSlug: "parts-accessories", categorySlug: "ram-and-ssds", categoryName: "RAM and SSDs",
    price: 5200, shop: 18, warehouse: 22, warrantyMonths: 36,
    keySpecs: ["DDR4-3200 SO-DIMM", "Fits most 2018+ laptops"],
    attributes: { type: "Memory" },
    specs: [["Type", "DDR4 SO-DIMM"], ["Speed", "3200 MT/s"], ["Capacity", "16 GB"]],
    description: "Laptop memory upgrade. Free fitting at the shop when bought with a laptop.",
  }),
  stocked({
    id: "p-samsung-870-1tb", slug: "samsung-870-evo-1tb-ssd", name: "Samsung 870 EVO 1 TB SATA SSD",
    brand: "Samsung", brandSlug: "samsung", departmentSlug: "parts-accessories", categorySlug: "ram-and-ssds", categoryName: "RAM and SSDs",
    price: 11900, shop: 3, warehouse: 0, warrantyMonths: 60,
    keySpecs: ['2.5" SATA', "Up to 560 MB/s"],
    attributes: { type: "Storage" },
    specs: [["Form", '2.5" SATA III'], ["Capacity", "1 TB"], ["Read speed", "Up to 560 MB/s"]],
    description: "A fast, reliable SSD upgrade for laptops and desktops with a 2.5\" bay.",
    rating: { average: 4.9, count: 22 },
  }),
  // Parts for the parts finder (A1.13). Which machines each fits comes from the ERP's parts rules.
  stocked({
    id: "p-kingston-32gb", slug: "kingston-32gb-ddr4-3200-sodimm", name: "Kingston 32 GB DDR4-3200 laptop memory",
    brand: "Kingston", brandSlug: "kingston", departmentSlug: "parts-accessories", categorySlug: "ram-and-ssds", categoryName: "RAM and SSDs",
    price: 11900, shop: 6, warehouse: 8, warrantyMonths: 36,
    keySpecs: ["DDR4-3200 SO-DIMM", "32 GB"],
    attributes: { type: "Memory" },
    specs: [["Type", "DDR4 SO-DIMM"], ["Speed", "3200 MT/s"], ["Capacity", "32 GB"], ["Part number", "KVR32S22D8/32"]],
    description: "A big laptop memory upgrade for heavy multitasking. Check your machine's maximum in the parts finder.",
  }),
  stocked({
    id: "p-crucial-16gb-2666", slug: "crucial-16gb-ddr4-2666-sodimm-refurbished", name: "Crucial 16 GB DDR4-2666 laptop memory",
    brand: "Crucial", brandSlug: "crucial", departmentSlug: "parts-accessories", categorySlug: "ram-and-ssds", categoryName: "RAM and SSDs",
    price: 3900, shop: 9, warehouse: 0, warrantyMonths: 6,
    keySpecs: ["DDR4-2666 SO-DIMM", "Tested pull"],
    attributes: { type: "Memory", condition: "Refurbished · tested" },
    specs: [["Type", "DDR4 SO-DIMM"], ["Speed", "2666 MT/s"], ["Capacity", "16 GB"], ["Part number", "CT16G4SFD8266"]],
    description: "Tested memory taken from upgraded laptops, with a 6-month Deed warranty.",
  }),
  stocked({
    id: "p-crucial-16gb-ddr5", slug: "crucial-16gb-ddr5-4800-sodimm", name: "Crucial 16 GB DDR5-4800 laptop memory",
    brand: "Crucial", brandSlug: "crucial", departmentSlug: "parts-accessories", categorySlug: "ram-and-ssds", categoryName: "RAM and SSDs",
    price: 6900, shop: 4, warehouse: 6, warrantyMonths: 36,
    keySpecs: ["DDR5-4800 SO-DIMM", "For 2022+ laptops"],
    attributes: { type: "Memory" },
    specs: [["Type", "DDR5 SO-DIMM"], ["Speed", "4800 MT/s"], ["Capacity", "16 GB"], ["Part number", "CT16G48C40S5"]],
    description: "Memory for newer laptops with DDR5 slots. It doesn't fit DDR4 machines.",
  }),
  stocked({
    id: "p-samsung-980-1tb", slug: "samsung-980-1tb-nvme-m2-ssd", name: "Samsung 980 1 TB NVMe M.2 SSD",
    brand: "Samsung", brandSlug: "samsung", departmentSlug: "parts-accessories", categorySlug: "ram-and-ssds", categoryName: "RAM and SSDs",
    price: 9900, shop: 5, warehouse: 7, warrantyMonths: 60,
    keySpecs: ["M.2 2280 NVMe", "Up to 3,500 MB/s"],
    attributes: { type: "Storage" },
    specs: [["Form", "M.2 2280, PCIe NVMe"], ["Capacity", "1 TB"], ["Read speed", "Up to 3,500 MB/s"], ["Part number", "MZ-V8V1T0BW"]],
    description: "A fast SSD for laptops with an M.2 NVMe slot. We clone your old drive for you when we fit it.",
  }),
  stocked({
    id: "p-lenovo-65w-usbc", slug: "lenovo-65w-usb-c-charger", name: "Lenovo 65 W USB-C charger",
    brand: "Lenovo", brandSlug: "lenovo", departmentSlug: "parts-accessories", categorySlug: "batteries-chargers", categoryName: "Batteries and chargers",
    price: 2800, shop: 14, warehouse: 20, warrantyMonths: 12,
    keySpecs: ["USB-C", "65 W"],
    attributes: { type: "Charger" },
    specs: [["Connector", "USB-C"], ["Power", "65 W"], ["Part number", "4X20M26268"]],
    description: "A genuine Lenovo USB-C charger. It also charges most USB-C laptops and phones.",
  }),
  stocked({
    id: "p-lenovo-5b10w13930", slug: "lenovo-5b10w13930-battery", name: "Lenovo 5B10W13930 battery",
    brand: "Lenovo", brandSlug: "lenovo", departmentSlug: "parts-accessories", categorySlug: "batteries-chargers", categoryName: "Batteries and chargers",
    price: 7400, shop: 4, warehouse: 3, warrantyMonths: 12,
    keySpecs: ["50 Wh internal battery", "Fitted free"],
    attributes: { type: "Battery" },
    specs: [["Capacity", "50 Wh"], ["Part number", "5B10W13930"], ["Fitting", "Free at the shop"]],
    description: "A genuine internal battery for the ThinkPad T14 Gen 1 and T490, fitted free at the shop.",
  }),
  stocked({
    id: "p-lenovo-01av489", slug: "lenovo-01av489-battery", name: "Lenovo 01AV489 battery",
    brand: "Lenovo", brandSlug: "lenovo", departmentSlug: "parts-accessories", categorySlug: "batteries-chargers", categoryName: "Batteries and chargers",
    price: 6900, shop: 3, warehouse: 2, warrantyMonths: 12,
    keySpecs: ["24 Wh internal battery", "Fitted free"],
    attributes: { type: "Battery" },
    specs: [["Capacity", "24 Wh"], ["Part number", "01AV489"], ["Fitting", "Free at the shop"]],
    description: "The internal battery for the ThinkPad T480 and T470, fitted free at the shop.",
  }),
  stocked({
    id: "p-screen-14-fhd-30pin", slug: "14-inch-full-hd-ips-laptop-screen-30-pin", name: "14\" Full HD IPS laptop screen, 30-pin",
    brand: "BOE", brandSlug: "boe", departmentSlug: "parts-accessories", categorySlug: "laptop-parts", categoryName: "Laptop parts",
    price: 8500, shop: 2, warehouse: 4, warrantyMonths: 6,
    keySpecs: ["14\" 1920 × 1080 IPS", "30-pin eDP"],
    attributes: { type: "Screen" },
    specs: [["Size", "14\" IPS, matte"], ["Resolution", "1920 × 1080"], ["Connector", "30-pin eDP"], ["Part number", "NV140FHM-N49"]],
    description: "A replacement screen for many 14\" business laptops. Fitting is a repair; book it with the screen.",
  }),
  stocked({
    id: "p-kb-thinkpad-t480", slug: "lenovo-thinkpad-t480-keyboard", name: "Lenovo ThinkPad T480 keyboard, UK layout",
    brand: "Lenovo", brandSlug: "lenovo", departmentSlug: "parts-accessories", categorySlug: "laptop-parts", categoryName: "Laptop parts",
    price: 3500, shop: 3, warehouse: 2, warrantyMonths: 6,
    keySpecs: ["UK layout", "With TrackPoint"],
    attributes: { type: "Keyboard" },
    specs: [["Layout", "UK"], ["Backlight", "No"], ["Part number", "01HX419"]],
    description: "A replacement keyboard for the ThinkPad T480.",
  }),
];

/** Sample weekly sales for "Selling fast" (the ERP sends soldLast7Days on the real catalogue). */
const SAMPLE_SOLD: Record<string, number> = { "r-t480-k21": 9, "p-hp-250-g9": 7, "p-tplink-ax55": 5, "r-7490-2lm": 4, "p-logitech-m185": 12 };
export const mockProducts: unknown[] = sampleProducts.map((p) => {
  const id = (p as { id: string }).id;
  return id in SAMPLE_SOLD ? { ...(p as object), soldLast7Days: SAMPLE_SOLD[id] } : p;
});

/** Partner listings (§3, Phase 3): no Deed stock; the vendor confirms before the customer pays. */
function partner(p: {
  id: string; slug: string; name: string; brand: string; brandSlug: string; departmentSlug: string; categorySlug: string; categoryName: string;
  mode: "new_vendor" | "vendor_refurbished"; price: number; min: number; max: number; orderable: boolean; warrantyMonths: number;
  keySpecs: string[]; attributes: Record<string, string>; specs: [string, string][]; description: string; worksWith?: string[];
}) {
  const warranty = p.mode === "vendor_refurbished"
    ? { months: p.warrantyMonths, provider: "vendor", providerName: "Partner", terms: "The partner's own warranty, handled through Deed." }
    : { months: p.warrantyMonths, provider: "manufacturer", providerName: p.brand };
  return {
    id: p.id, slug: p.slug, mode: p.mode, name: p.name, brand: p.brand, brandSlug: p.brandSlug, departmentSlug: p.departmentSlug,
    categorySlug: p.categorySlug, categoryName: p.categoryName, description: p.description, keySpecs: p.keySpecs,
    attributes: { condition: p.mode === "vendor_refurbished" ? "Vendor-refurbished" : "New · from a partner", ...p.attributes },
    specs: p.specs.map(([label, value]) => ({ label, value })), inTheBox: [], price: p.price, stock: [],
    vendorOption: { price: p.price, leadTimeDaysMin: p.min, leadTimeDaysMax: p.max, warranty, orderable: p.orderable },
    warranty, images: [], worksWith: p.worksWith ?? [], addOnIds: [], updatedAt: iso(-5 * HOUR),
  };
}

mockProducts.push(
  partner({
    id: "v-hp-m404dw", slug: "hp-laserjet-pro-m404dw", name: "HP LaserJet Pro M404dw", brand: "HP", brandSlug: "hp",
    departmentSlug: "printers-scanners", categorySlug: "printers", categoryName: "Printers", mode: "new_vendor",
    price: 46800, min: 3, max: 5, orderable: true, warrantyMonths: 12,
    keySpecs: ["Mono laser, 38 ppm", "Wi-Fi, Ethernet"], attributes: { "print type": "Laser" },
    specs: [["Print", "Mono laser, 38 ppm"], ["Duty cycle", "80,000 pages / month"], ["Connectivity", "Wi-Fi, Ethernet, USB"]],
    description: "A fast, reliable mono laser printer for busy offices. Supplied by a partner; we confirm stock and price with you before you pay.",
  }),
  partner({
    id: "v-optiplex-7070", slug: "dell-optiplex-7070-sff-core-i5-vendor-refurbished", name: "Dell OptiPlex 7070 SFF — Core i5, 8 GB, 256 GB", brand: "Dell", brandSlug: "dell",
    departmentSlug: "desktops-monitors", categorySlug: "desktops", categoryName: "Desktops", mode: "vendor_refurbished",
    price: 24000, min: 2, max: 4, orderable: true, warrantyMonths: 3,
    keySpecs: ["Core i5 9th Gen", "Small form factor"], attributes: { processor: "Core i5" },
    specs: [["Processor", "Intel Core i5-9500"], ["Memory", "8 GB"], ["Storage", "256 GB SSD"], ["Vendor's description", "Refurbished, light cosmetic wear"]],
    description: "A compact office desktop refurbished by our partner, sold with the partner's own description and warranty. It has no Deed grade or unit passport.",
  }),
  partner({
    id: "v-apc-ups-1500", slug: "apc-back-ups-1500va", name: "APC Back-UPS 1500VA", brand: "APC", brandSlug: "apc",
    departmentSlug: "networking", categorySlug: "ups", categoryName: "UPS", mode: "new_vendor",
    price: 27500, min: 3, max: 5, orderable: false, warrantyMonths: 24,
    keySpecs: ["1500 VA, line interactive", "6 outlets"], attributes: { ports: "6 outlets" },
    specs: [["Capacity", "1500 VA / 900 W"], ["Type", "Line interactive"], ["Outlets", "6"]],
    description: "Battery backup for a desktop, router and monitor. The partner's latest price is being reviewed, so it can't be ordered right now.",
  }),
);

/** Departments, order and icons as saved in ERP → Settings → Online store. */
export const mockMenuDepartments = [
  { slug: "laptops", name: "Laptops", icon: "laptop", kind: "products", blurb: "Tested renewed and new, ready to collect today",
    featured: { eyebrow: "Black November", title: "Up to 15% off tested EliteBooks and ThinkPads", href: "/deals", cta: "Shop the sale" } },
  { slug: "desktops-monitors", name: "Desktops & monitors", navLabel: "Desktops", icon: "desktop", kind: "products", blurb: "Office desktops, monitors and docks" },
  { slug: "printers-scanners", name: "Printers & scanners", navLabel: "Printers", icon: "print", kind: "products", blurb: "Printers, toner and ink" },
  { slug: "cctv-security", name: "CCTV & security", navLabel: "CCTV", icon: "video", kind: "products", blurb: "Cameras, recorders and alarms",
    featured: { eyebrow: "Installed for you", title: "4-camera kit, supplied and installed", href: "/services#cctv", cta: "Ask for a quote" } },
  { slug: "networking", name: "Networking", icon: "network-wired", kind: "products", blurb: "Routers, switches and access points" },
  { slug: "software", name: "Software", icon: "compact-disc", kind: "products", blurb: "Licensed Office and Windows" },
  { slug: "parts-accessories", name: "Parts & accessories", navLabel: "Accessories", icon: "memory", kind: "products", blurb: "RAM, SSDs, batteries and chargers" },
  { slug: "it-services", name: "IT services", icon: "headset", kind: "services", blurb: "Support, installation and setup for offices" },
];

export const mockLocations: unknown[] = [
  { id: "loc-shop", name: "Sample shop, Nairobi CBD", kind: "shop", address: "Sample street, Nairobi CBD", town: "Nairobi",
    lat: -1.2841, lng: 36.8233, hours: [{ days: "Mon–Fri", hours: "08:30–18:30" }, { days: "Sat", hours: "09:00–16:00" }, { days: "Sun", hours: "Closed" }] },
  { id: "loc-xpress-a", name: "Sample Xpress point A, Westlands", kind: "xpress", address: "Sample road, Westlands", town: "Nairobi",
    lat: -1.2676, lng: 36.8108, hours: [{ days: "Mon–Sat", hours: "08:00–20:00" }, { days: "Sun", hours: "10:00–16:00" }] },
  { id: "loc-xpress-b", name: "Sample Xpress point B, Kasarani", kind: "xpress", address: "Sample avenue, opposite the stage, Kasarani", town: "Nairobi",
    lat: -1.2219, lng: 36.8997, hours: [{ days: "Mon–Sat", hours: "07:30–21:00" }, { days: "Sun", hours: "Closed" }] },
  { id: "loc-xpress-c", name: "Sample Xpress point C, Ruaka", kind: "xpress", address: "Sample lane, Ruaka", town: "Kiambu",
    lat: -1.2066, lng: 36.7783, hours: [{ days: "Mon–Fri", hours: "09:00–19:00" }, { days: "Sat", hours: "09:00–17:00" }, { days: "Sun", hours: "Closed" }] },
];
