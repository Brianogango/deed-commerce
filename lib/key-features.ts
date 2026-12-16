/**
 * Key features by kind of product. A laptop is compared on processor, memory and storage; a monitor on
 * size, resolution, panel, refresh rate, ports and stand; a printer on ink tank or laser, colour, what it
 * does (print, copy, scan), how it connects and duplex. Each feature is read from the ERP's spec rows when
 * one names it, else from the product's name and description, which for vendor items carry the details
 * ("… 23.8" FHD Monitor - Integrated Speakers - Height/Tilt Adjustable - HDMI, VGA, Audio Ports").
 * Nothing is invented: a feature shows only when the text says it.
 */

export type ProductKind = "computer" | "monitor" | "printer" | "ink" | "network" | "cctv" | "power" | "storage" | "audio" | "input" | "bag" | "other";

export interface Feature {
  kind: string;
  label: string;
  value: string;
}

interface Rule {
  kind: string;
  label: string;
  /** A spec row whose label this matches gives the value as it is. */
  labels?: RegExp;
  /** Otherwise the value read from the product's text; null when the text doesn't say. */
  read: (t: string) => string | null;
}

const first = (t: string, re: RegExp, f: (m: RegExpMatchArray) => string) => {
  const m = t.match(re);
  return m ? f(m) : null;
};
/** Every listed word the text names, in the list's order: "HDMI, DisplayPort, VGA". */
const named = (t: string, words: [RegExp, string][], join = ", ") => {
  const out = words.filter(([re]) => re.test(t)).map(([, w]) => w);
  return out.length ? [...new Set(out)].join(join) : null;
};
const max = (t: string, re: RegExp) => {
  const all = [...t.matchAll(re)].map((m) => Number(m[1])).filter((n) => Number.isFinite(n) && n > 0);
  return all.length ? Math.max(...all) : null;
};

const SCREEN = /(\d{2}(?:\.\d)?)\s*(?:"|”|''|-?\s*inch(?:es)?\b|in\b)/i;
const screenSize = (t: string) => first(t, SCREEN, (m) => `${m[1]}"`);

const RESOLUTION: [RegExp, string][] = [
  [/\b(8k|7680\s*[x×]\s*4320)\b/i, "8K"],
  [/\b(5k|5120\s*[x×]\s*2880)\b/i, "5K"],
  [/\b(4k|uhd|ultra hd|3840\s*[x×]\s*2160|2160p)\b/i, "4K UHD"],
  [/\b(wqhd|qhd|2k|2560\s*[x×]\s*1440|1440p)\b/i, "QHD 1440p"],
  [/\b(wuxga|1920\s*[x×]\s*1200)\b/i, "WUXGA 1920×1200"],
  [/\b(fhd|full\s*hd|1920\s*[x×]\s*1080|1080p)\b/i, "Full HD 1080p"],
  [/\b(hd\+|1600\s*[x×]\s*900)\b/i, "HD+"],
  [/\b(1366\s*[x×]\s*768|720p)\b/i, "HD"],
];
const resolution = (t: string) => RESOLUTION.find(([re]) => re.test(t))?.[1] ?? null;

const PORTS: [RegExp, string][] = [
  [/\bhdmi\b/i, "HDMI"],
  [/\b(displayport|display port|\bdp\b)/i, "DisplayPort"],
  [/\b(usb[- ]?c|type[- ]?c|thunderbolt)\b/i, "USB-C"],
  [/\bvga\b/i, "VGA"],
  [/\bdvi\b/i, "DVI"],
  [/\busb (hub|ports?)\b/i, "USB hub"],
];

const RULES: Record<Exclude<ProductKind, "computer" | "other">, Rule[]> = {
  monitor: [
    { kind: "screen", label: "Screen", labels: /^(screen|screen size|display|display size|size)$/i, read: (t) => (screenSize(t) ? `${screenSize(t)}${/\bcurved\b/i.test(t) ? " curved" : ""}` : null) },
    { kind: "resolution", label: "Resolution", labels: /^resolution$/i, read: resolution },
    { kind: "panel", label: "Panel", labels: /^(panel|panel type)$/i, read: (t) => named(t, [[/\boled\b/i, "OLED"], [/\bmini[- ]?led\b/i, "Mini-LED"], [/\bips\b/i, "IPS"], [/\bva\b/i, "VA"], [/\btn\b/i, "TN"]], "/")?.concat(" panel") ?? null },
    { kind: "refresh", label: "Refresh rate", labels: /^(refresh rate|refresh)$/i, read: (t) => { const hz = max(t, /\b(\d{2,3})\s*hz\b/gi); return hz && hz >= 50 ? `${hz} Hz` : null } },
    { kind: "ports", label: "Ports", labels: /^(ports|inputs|connectivity|connections|interfaces?)$/i, read: (t) => named(t, PORTS) },
    { kind: "stand", label: "Stand", labels: /^(stand|ergonomics|adjustment)$/i, read: (t) => { const w = named(t, [[/\bheight\b/i, "height"], [/\btilt\b/i, "tilt"], [/\bswivel\b/i, "swivel"], [/\bpivot\b/i, "pivot"]], ", "); return w && /\b(adjust|stand|ergonomic|height|tilt|swivel|pivot)/i.test(t) ? `Adjustable ${w}` : null } },
    { kind: "speakers", label: "Audio", read: (t) => (/\b(built[- ]?in|integrated|dual)\s+speakers?\b|\bspeakers\b/i.test(t) ? "Built-in speakers" : null) },
    { kind: "response", label: "Response time", labels: /^response( time)?$/i, read: (t) => first(t, /\b(\d(?:\.\d)?)\s*ms\b/i, (m) => `${m[1]} ms response`) },
  ],
  printer: [
    { kind: "type", label: "Type", labels: /^(printer type|technology|print technology|type)$/i, read: (t) => /\b(ink ?tank|ecotank|smart tank|megatank|refillable|continuous ink|ciss)\b/i.test(t) ? "Ink tank" : /\blaser(jet)?\b/i.test(t) ? "Laser" : /\bdot[- ]matrix\b/i.test(t) ? "Dot matrix" : /\b(inkjet|deskjet|officejet|pixma)\b/i.test(t) ? "Inkjet" : /\bthermal\b/i.test(t) ? "Thermal" : null },
    { kind: "colour", label: "Colour", labels: /^(colou?r|print colou?r)$/i, read: (t) => /\b(monochrome|mono|black (and|&) white|b\/w)\b/i.test(t) ? "Black and white" : /\bcolou?r\b/i.test(t) ? "Colour" : null },
    { kind: "functions", label: "Functions", labels: /^(functions|function)$/i, read: (t) => named(t, [[/\bprint/i, "Print"], [/\bcop(y|ier)/i, "Copy"], [/\bscan/i, "Scan"], [/\bfax\b/i, "Fax"]], ", ") ?? (/\b(all[- ]in[- ]one|multifunction|mfp)\b/i.test(t) ? "All-in-one" : null) },
    { kind: "connectivity", label: "Connectivity", labels: /^(connectivity|interface|interfaces|connection)$/i, read: (t) => named(t, [[/\b(wi-?fi|wireless|wlan)\b/i, "Wi-Fi"], [/\b(ethernet|lan|network)\b/i, "Ethernet"], [/\busb\b/i, "USB"], [/\bbluetooth\b/i, "Bluetooth"]]) },
    { kind: "duplex", label: "Two-sided", read: (t) => (/\b(auto(matic)?[- ]?duplex|2-sided|two-sided|double-sided)\b/i.test(t) ? "Automatic two-sided printing" : null) },
    { kind: "speed", label: "Speed", labels: /^(print speed|speed)$/i, read: (t) => first(t, /\b(\d{1,3})\s*(ppm|pages per minute)\b/i, (m) => `${m[1]} pages per minute`) },
    { kind: "paper", label: "Paper size", labels: /^(paper size|max paper size)$/i, read: (t) => first(t, /\b(a3|a4)\b/i, (m) => `Up to ${m[1]!.toUpperCase()}`) },
    { kind: "borderless", label: "Borderless", read: (t) => (/\bborderless\b/i.test(t) ? "Borderless photo printing" : null) },
  ],
  ink: [
    { kind: "yield", label: "Page yield", labels: /^(yield|page yield)$/i, read: (t) => first(t, /\b(\d{1,2},?\d{3}|\d{3,5})\s*(pages|page yield)\b/i, (m) => `About ${m[1]} pages`) },
    { kind: "fits", label: "Fits", read: (t) => first(t, /\b(?:for|fits|compatible with)\s+([a-z0-9][\w\s/,-]{2,60}?)(?=\s*(?:$|[-–(]|\bprinters?\b))/i, (m) => `For ${m[1]!.trim()}`) },
    { kind: "volume", label: "Volume", read: (t) => first(t, /\b(\d{2,3})\s*ml\b/i, (m) => `${m[1]} ml`) },
  ],
  network: [
    { kind: "wifi", label: "Wi-Fi", labels: /^(wi-?fi|wireless standard)$/i, read: (t) => first(t, /\b(wi-?fi\s*\d[e]?|ax\d{3,5}|ac\d{3,4}|n\d{3})\b/i, (m) => m[1]!.toUpperCase().replace(/^WI-?FI\s*/, "Wi-Fi ")) },
    { kind: "speed", label: "Speed", read: (t) => /\b(10g|10 ?gbps|10 gigabit)\b/i.test(t) ? "10 Gigabit" : /\b(2\.5g|2\.5 ?gbps)\b/i.test(t) ? "2.5 Gigabit" : /\b(gigabit|1000 ?mbps|10\/100\/1000)\b/i.test(t) ? "Gigabit" : /\b(10\/100|fast ethernet)\b/i.test(t) ? "Fast Ethernet" : null },
    { kind: "ports", label: "Ports", labels: /^ports$/i, read: (t) => first(t, /\b(\d{1,2})[- ]?ports?\b/i, (m) => `${m[1]} ports`) },
    { kind: "bands", label: "Bands", read: (t) => (/\btri[- ]?band\b/i.test(t) ? "Tri-band" : /\bdual[- ]?band\b/i.test(t) ? "Dual-band" : null) },
    { kind: "poe", label: "PoE", read: (t) => (/\bpoe\+?\b/i.test(t) ? "PoE" : null) },
    { kind: "managed", label: "Management", read: (t) => (/\bunmanaged\b/i.test(t) ? "Unmanaged" : /\b(smart|managed|cloud)\b/i.test(t) && /\bswitch\b/i.test(t) ? "Managed" : null) },
  ],
  cctv: [
    { kind: "resolution", label: "Resolution", labels: /^resolution$/i, read: (t) => first(t, /\b(\d{1,2}(?:\.\d)?)\s*mp\b/i, (m) => `${m[1]} MP`) ?? resolution(t) },
    { kind: "type", label: "Type", read: (t) => /\b(ip|network|poe)\b/i.test(t) ? "IP" : /\b(turbo ?hd|hd-?tvi|hd-?cvi|analog(ue)?|ahd)\b/i.test(t) ? "Analogue HD" : null },
    { kind: "form", label: "Style", read: (t) => named(t, [[/\bdome\b/i, "Dome"], [/\bbullet\b/i, "Bullet"], [/\bturret\b/i, "Turret"], [/\bptz\b/i, "PTZ"]], "/") },
    { kind: "night", label: "Night vision", read: (t) => /\b(colou?rvu|full[- ]colou?r|colou?r night)\b/i.test(t) ? "Colour at night" : first(t, /\b(?:ir|night vision)[^0-9]{0,12}(\d{2,3})\s*m\b/i, (m) => `Night vision ${m[1]} m`) ?? (/\b(night vision|ir|infrared)\b/i.test(t) ? "Night vision" : null) },
    { kind: "channels", label: "Channels", read: (t) => first(t, /\b(\d{1,2})[- ]?(ch|channels?)\b/i, (m) => `${m[1]} channels`) },
    { kind: "audio", label: "Audio", read: (t) => (/\b(built[- ]?in mic|audio|microphone)\b/i.test(t) ? "Built-in mic" : null) },
  ],
  power: [
    { kind: "capacity", label: "Capacity", labels: /^(capacity|va|rating)$/i, read: (t) => { const va = first(t, /\b(\d{3,5})\s*va\b/i, (m) => `${m[1]} VA`); const w = first(t, /\b(\d{3,5})\s*w(atts?)?\b/i, (m) => `${m[1]} W`); return [va, w].filter(Boolean).join(" / ") || first(t, /\b(\d{1,2}(?:,\d{3})?\d{0,3})\s*mah\b/i, (m) => `${m[1]} mAh`) } },
    { kind: "type", label: "Type", read: (t) => /\bonline\b/i.test(t) && /\bups\b/i.test(t) ? "Online UPS" : /\bline[- ]interactive\b/i.test(t) ? "Line-interactive" : /\b(offline|standby)\b/i.test(t) ? "Standby" : null },
    { kind: "outlets", label: "Outlets", read: (t) => first(t, /\b(\d{1,2})\s*(outlets?|sockets?|ways?)\b/i, (m) => `${m[1]} outlets`) },
    { kind: "avr", label: "Protection", read: (t) => named(t, [[/\bavr\b/i, "AVR"], [/\bsurge\b/i, "Surge protection"]]) },
  ],
  storage: [
    { kind: "capacity", label: "Capacity", labels: /^(capacity|storage|size)$/i, read: (t) => first(t, /\b(\d+(?:\.\d+)?)\s*(tb|gb)\b/i, (m) => `${m[1]} ${m[2]!.toUpperCase()}`) },
    { kind: "type", label: "Type", read: (t) => /\bnvme\b/i.test(t) ? "NVMe SSD" : /\bssd\b/i.test(t) ? "SSD" : /\b(hdd|hard (disk|drive))\b/i.test(t) ? "Hard drive" : /\b(flash|pendrive|usb drive)\b/i.test(t) ? "Flash drive" : /\b(micro ?sd|sd card|memory card)\b/i.test(t) ? "Memory card" : null },
    { kind: "interface", label: "Connection", read: (t) => first(t, /\b(usb[- ]?3\.\d(?: gen ?\d)?|usb[- ]?c|thunderbolt ?\d?|sata(?: iii)?|pcie(?: gen ?\d)?|m\.2)\b/i, (m) => m[1]!.toUpperCase().replace(/^USB-?C$/, "USB-C")) },
    { kind: "speed", label: "Speed", read: (t) => { const mb = max(t, /\b(\d{3,5})\s*mb\/s\b/gi); return mb ? `Up to ${mb} MB/s` : null } },
    { kind: "form", label: "Form", read: (t) => (/\b(portable|external)\b/i.test(t) ? "Portable" : /\b2\.5\s*("|inch)/i.test(t) ? '2.5"' : /\b3\.5\s*("|inch)/i.test(t) ? '3.5"' : null) },
  ],
  audio: [
    { kind: "connection", label: "Connection", read: (t) => named(t, [[/\bbluetooth\b/i, "Bluetooth"], [/\b(wireless|2\.4\s*ghz)\b/i, "Wireless"], [/\busb\b/i, "USB"], [/\b3\.5\s*mm\b/i, "3.5 mm jack"]]) },
    { kind: "anc", label: "Noise cancelling", read: (t) => (/\b(anc|noise[- ]cancell?ing)\b/i.test(t) ? "Noise cancelling" : null) },
    { kind: "mic", label: "Microphone", read: (t) => (/\b(mic|microphone)\b/i.test(t) ? "With microphone" : null) },
    { kind: "battery", label: "Battery", read: (t) => first(t, /\b(\d{1,3})\s*(h|hrs?|hours)\b/i, (m) => `${m[1]} hours battery`) },
  ],
  input: [
    { kind: "connection", label: "Connection", read: (t) => named(t, [[/\bbluetooth\b/i, "Bluetooth"], [/\b(wireless|2\.4\s*ghz)\b/i, "Wireless"], [/\b(wired|usb)\b/i, "USB"]]) },
    { kind: "set", label: "Set", read: (t) => (/\b(combo|keyboard (and|&) mouse|set)\b/i.test(t) ? "Keyboard and mouse" : null) },
    { kind: "dpi", label: "DPI", read: (t) => { const d = max(t, /\b(\d{3,5})\s*dpi\b/gi); return d ? `${d} DPI` : null } },
    { kind: "layout", label: "Keys", read: (t) => named(t, [[/\bbacklit\b/i, "Backlit"], [/\bmechanical\b/i, "Mechanical"], [/\bergonomic\b/i, "Ergonomic"], [/\b(silent|quiet)\b/i, "Silent"]]) },
  ],
  bag: [
    { kind: "fits", label: "Fits", read: (t) => (screenSize(t) ? `Laptops up to ${screenSize(t)}` : null) },
    { kind: "style", label: "Style", read: (t) => named(t, [[/\bbackpack\b/i, "Backpack"], [/\bsleeve\b/i, "Sleeve"], [/\b(messenger|shoulder)\b/i, "Shoulder bag"], [/\btrolley\b/i, "Trolley"]]) },
    { kind: "water", label: "Material", read: (t) => (/\bwater[- ]?(proof|resistant|repellent)\b/i.test(t) ? "Water-resistant" : null) },
  ],
}

/** What sort of product this is, from its category first, then its name. */
export function productKind(p: { name?: string; categoryName?: string; departmentSlug?: string }): ProductKind {
  const cat = `${p.categoryName ?? ""}`.toLowerCase();
  const name = `${p.name ?? ""}`.toLowerCase();
  const both = `${cat} ${name}`;
  // A mouse in "Laptop accessories" is an input device, not a computer.
  if (/\baccessories\b/.test(cat) && /\b(mouse|mice|keyboard)\b/.test(name) && !/\b(pad|mat|cover|skin|sleeve)\b/.test(name)) return "input";
  const is = (re: RegExp) => re.test(cat) || (!cat || cat === "other" ? re.test(name) : false);
  if (/\b(ink|toner|cartridge|ribbon|drum unit)\b/.test(both) && !/\bprinters?\b/.test(both)) return "ink";
  if (is(/\b(laptops?|notebooks?|desktops?|all[- ]in[- ]ones?|workstations?|mini pcs?|tablets?|chromebooks?|macbook|imac|computers?)\b/)) return "computer";
  if (is(/\bmonitors?\b/) || (/\bmonitor\b/.test(name) && !/\b(arm|stand|mount|bracket)\b/.test(name))) return "monitor";
  if (is(/\b(printers?|scanners?|copiers?|photocopiers?|mfp)\b/) || /\b(ecotank|laserjet|deskjet|officejet|pixma|smart tank)\b/.test(name)) return "printer";
  if (is(/\b(cctv|cameras?|nvr|dvr|surveillance|security)\b/)) return "cctv";
  if (is(/\b(routers?|switch(es)?|access points?|networking|network|wi-?fi|mesh|modems?)\b/)) return "network";
  if (is(/\b(ups|power|surge|power banks?|inverters?|batteries)\b/)) return "power";
  if (is(/\b(storage|ssd|hdd|hard (drives?|disks?)|flash|memory cards?|external drives?)\b/)) return "storage";
  if (is(/\b(headsets?|headphones?|earbuds|speakers?|audio|microphones?)\b/)) return "audio";
  if (is(/\b(mouse|mice|keyboards?|combo)\b/)) return "input";
  if (is(/\b(bags?|backpacks?|sleeves?|cases?)\b/)) return "bag";
  if (p.departmentSlug === "laptops") return "computer";
  if (p.departmentSlug === "printers-scanners") return "printer";
  if (p.departmentSlug === "networking") return "network";
  if (p.departmentSlug === "cctv-security") return "cctv";
  return "other";
}

/**
 * The key features of a product that isn't a computer, in the order buyers compare them (at most
 * `limit`). Computers keep the processor/memory/storage sheet (lib/spec-sheet.ts).
 */
export function keyFeatures(
  p: { name?: string; categoryName?: string; departmentSlug?: string; description?: string; specs: { label: string; value: string }[] },
  limit = 6,
): Feature[] {
  const kind = productKind(p);
  if (kind === "computer" || kind === "other") return [];
  const text = [p.name ?? "", p.description ?? "", ...p.specs.map((s) => `${s.label} ${s.value}`)].join(" · ");
  const out: Feature[] = [];
  for (const r of RULES[kind]) {
    const row = r.labels ? p.specs.find((s) => r.labels!.test(s.label.trim()) && s.value.trim()) : undefined;
    const value = row ? row.value.trim() : r.read(text);
    if (value) out.push({ kind: r.kind, label: r.label, value });
    if (out.length >= limit) break;
  }
  return out;
}
