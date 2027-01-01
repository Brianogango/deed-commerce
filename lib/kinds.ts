import type { Product } from "@/lib/erp/types";

/**
 * The type of an item inside its category ("Line-interactive UPS", "Access points", "Toner"), read from its
 * name. The ERP files products one level deep ("Networking", "Power Backup Solutions"), which tells a customer
 * little; the names already say what each thing is. Only what a name states is used: an item whose name does
 * not say gets no type and is still found under its department. Rules run in order, the first match wins, so
 * the narrow ones ("UPS battery", "mouse pad") stand before the broad ones ("UPS", "mouse").
 */
type Rule = [kind: string, name: RegExp, not?: RegExp];

const POWER: Rule[] = [
  ["UPS batteries & add-ons", /battery (expansion|extension|pack|module)|^(?!.*\bups\b).*batter(y|ies)|lead.?acid|snmp card|rail kit|\bpdu\b/i],
  ["Online UPS", /\bonline\b.*\bups\b|\bups\b.*\bonline\b|double conversion/i],
  ["Line-interactive UPS", /line.?interactive/i],
  ["Rack-mount UPS", /rack.?mount/i],
  ["Inverters & solar", /inverter|solar|power station/i],
  ["Stabilisers & surge protectors", /stabili[sz]er|\bavr\b|surge/i],
  ["Power cables & extensions", /extension|multi.?plug/i],
  ["Backup UPS", /\bups\b|uninterrupt/i],
];

const CCTV: Rule[] = [
  ["CCTV recorders", /\b[dn]vr|[xn]vr\d|video recorder/i],
  ["CCTV & security cameras", /hdcvi|\bipc\b|dh-ipc|(security|network|dome|bullet|ip|cctv|home security wi-?fi) camera|camera.*(hac|tapo)|tapo.*camera|mp bullet/i],
];

const NETWORK: Rule[] = [
  ...CCTV,
  ["Access points", /access point|\bap\b|\bcpe\b|u7-lite|eap\d/i],
  ["Range extenders", /range extender|wi-?fi extender|repeater|booster/i],
  ["Wi-Fi & network adapters", /(wireless|wi-?fi|network|ethernet|bluetooth).*(ada?pte?rs?|adpater|\bcard)\b|rj45 adapter|to lan\b|wn[78]\d\dn\b/i, /\d+\s*v\b|ups|router/i],
  ["Switches & PoE", /\bswitch\b|\bpoe\b|\bd[ge]s-/i],
  ["Network controllers", /(omada|unifi).*controller/i],
  ["Satellite internet", /starlink|satellite/i],
  ["Routers & gateways", /router|gateway|firewall|mobile wi-?fi|\bmifi\b|mesh|archer [ac]x?\d/i, /adapt[eo]r/i],
  ["Cabinets & patch panels", /cabinet|patch panel|faceplate|wall plate|keystone|trunking|rack\b/i],
  ["Connectors & tools", /modular plug|(module|adapter) rj45|rj45 (jack|connector)|crimping|antenna/i],
  ["Network cables", /cat\.? ?[5-8]|patch cord|(ethernet|network|utp|console) (patch )?cable|pfm92/i],
  ["Projectors", /projector/i],
];

const CONSUMABLES: Rule[] = [
  ["Drums & maintenance", /drum|maint[ae]n|waste ink|developer|charge roller|cleaning (blade|kit)/i],
  ["Ribbons", /ribbon/i],
  ["Toner", /toner/i],
  ["Ink bottles", /ink bottle|ink cart epson 1\d\d\b/i],
  ["Ink cartridges", /ink cart|\bink\b.*cartridge/i],
];

const PRINTERS: Rule[] = [
  ["Scanners", /scanjet|\bscanner\b/i],
  ["ID card printers", /\bid printer|card printer|fargo/i],
  ["Receipt & label printers", /receipt|label print|thermal|barcode/i],
  ["Ink tank printers", /ink tank|ecotank|smart tank|epson l\d{3,5}\b/i],
  ["Laser printers", /laser|ecosys/i],
  ["Inkjet printers", /inkjet|deskjet|officejet/i],
  ["Projectors", /projector/i],
  ["Note counters", /note counter|money counter|bill counter/i],
  ...CONSUMABLES,
];

const SOFTWARE: Rule[] = [
  ["Antivirus & security", /kaspersky|bitdefender|mcafee|norton|\beset\b|antivirus|internet security/i],
  ["Microsoft 365 & Office", /microsoft 365|office (20|365|home)/i],
  ["Windows", /windows (1\d|server)/i],
];

const ALL_IN_ONE: Rule = ["All-in-one PCs", /all.?in.?one|\baio\b|\bimac\b|proone/i];
const DESKTOPS: Rule[] = [
  ALL_IN_ONE,
  ["POS systems", /\bpos\b|engage one/i],
  ["Gaming PCs", /omen|victus|gaming|legion/i],
  ["Workstations", /workstation|precision|thinkstation/i],
  ["Mini PCs", /\bmini\b|micro\b|\btiny\b|usdt|\d{4}m\b|\bm\d{2,3}q\b/i],
  ["Tower PCs", /tower|custom pc/i],
  ["Office desktops", /optiplex|thinkcent|elitedesk|prodesk|\bsff\b|small form|\bhp \d{3} g\d/i],
];

const LAPTOPS: Rule[] = [
  ["MacBooks", /macbook/i],
  ["Gaming laptops", /omen|victus|gaming|legion|\brog\b|\btuf\b|nitro|predator|alienware/i],
  ["2-in-1 & convertible", /x360|yoga|\bflex\b|2.?in.?1|surface/i],
  ["Workstation laptops", /precision|zbook|thinkpad p\d/i],
  ["Business laptops", /elitebook|probook|latitude|thinkpad|thinkbook|dragonfly|\bdell pro\b|\bhp pro\b/i],
];

const PHONES: Rule[] = [
  ["Tablets", /\bipad\b|\btablet\b|\btab\b/i],
  ["Phones", /iphone \d|galaxy [asmz]\d|samsung s\d\d/i],
  ["TVs", /\btv\b|qled|oled 4k/i],
  ["Smart home", /smart.*(socket|plug|bulb)/i],
];

/** Accessories, parts and everything filed anywhere else. */
const GENERAL: Rule[] = [
  ["Phone covers & protectors", /phone (cover|protector)|screen protector|silicone case|samsung s\d\d cover/i],
  ["Stands & holders", /(wall|tv) bracket|phone holder|phone stand|laptop stand|foldable holder|bike mount/i],
  ["Tools & cleaning", /screwdriver|crimping|foam clean|microfiber|thermal paste/i],
  ["Laptop locks", /\block\b/i],
  ...CCTV,
  ["Camera & creator gear", /microphone|lavalier|dji|godox|tripod|gimbal|softbox|light stand|video light|selfie|osmo|litemons/i],
  ["Webcams & conferencing", /webcam|conference ?cam|conferencing system|meetup|logitech group|rally|bcc950|scribe/i],
  ["Presenters", /presenter|presentation remote/i],
  ["Headsets & headphones", /headset|headphone|earbud|blackwire|voyager|evolve ?\d|soundcore/i],
  ["Speakers", /speaker|partybox/i],
  ["Laptop screens", /\bscreen\b|lcd screen|touchscreen/i, /protector|stylus|monitor|tablet|\btab\b/i],
  ...PHONES,
  ...CONSUMABLES,
  ["UPS & backup power", /\bups\b|lead.?acid/i],
  ["Drive enclosures", /enclosure|caddy|hard drive box|duplicator|hdd converter/i],
  ["Flash drives", /flash (drive|disk)/i],
  ["Memory cards", /micro ?sd|sdxc|sdhc|memory card/i, /reader/i],
  ["SSDs", /\bssd|solid state/i],
  ["Hard drives", /\bhdd\b|hard ?d(isk|rive)|hardisk/i],
  ["RAM", /\bram\b|dimm|\bddr\d|pc5-/i],
  ["Power banks", /power ?bank|battery charger case/i],
  ["Laptop batteries", /batter(y|ies)/i, /cable/i],
  ["Laptop parts", /motherboard|\bfan\b|bezel|rubber|battery cable|display cable/i],
  ["Keyboard & mouse sets", /combo|keyboard\s*(&|and|\+)\s*mouse/i, /cleaning|lock/i],
  ["Mouse pads & wrist rests", /mouse ?pad|wrist rest/i],
  ["Laptop keyboards", /keyboard/i, /logitech|external|wired|wireless|mechanical|sticker|case|bluetooth/i],
  ["Keyboards", /keyboard|logitech k\d{3}/i, /sticker|case/i],
  ["Mice", /\bmouse\b/i],
  ["Laptop bags & sleeves", /backpack|bagpack|sleeve|laptop bag/i],
  ["Docks & hubs", /\bdock|\bhub\b|\d+\s*-?\s*in\s*-?\s*1\b|multifunction adapter|card reader/i],
  ["Power cables & extensions", /extension socket|multi.?plugs?|(power|flower) cables?\b|\bpdu\b/i],
  ["Chargers & power adapters", /charger|power adapter|travel (power )?(converter )?adapter|\d+w\b.*adapt?er|\bpin\b.*adapt?er|\d+v\b.*adapt[eo]r|adapt[eo]rs?\b.*\d+v\b|original adapter|-? ?\d+ ?w adap/i, /cable/i],
  ["Stands & holders", /\bstand\b|\bholder\b/i],
  ["Monitors", /\bmonitor\b/i],
  ...NETWORK,
  ["Display cables & adapters", /hdmi|\bvga\b|displayport|\bdvi\b|\bdp\b|display to display/i],
  ["USB & data cables", /(usb|type.?c|thunderbolt|magsafe|sata|charging|printer).*\bcable/i],
  ["USB adapters", /usb.*(adapter|converter)|ps2/i],
];

const SCOPES: [category: RegExp, rules: Rule[]][] = [
  [/accessor|parts|component/, GENERAL],
  [/laptop/, LAPTOPS],
  [/monitor/, []],
  [/desktop/, DESKTOPS],
  [/consumable|toner|\bink\b/, CONSUMABLES],
  [/printer|scanner/, PRINTERS],
  [/network|router/, NETWORK],
  [/power|ups/, POWER],
  [/software|licen/, SOFTWARE],
  [/cctv|security/, [...CCTV, ...NETWORK]],
];

/** A monitor by what sets it apart: gaming, conferencing, else its size. */
function monitorKind(name: string): string | undefined {
  if (ALL_IN_ONE[1].test(name)) return ALL_IN_ONE[0];
  if (/curved|gaming|odyssey|\b(144|165|240) ?hz/i.test(name)) return "Gaming & curved monitors";
  if (/conferenc|usb-?c\b/i.test(name)) return "USB-C & conferencing monitors";
  const size = Number(name.match(/\b(\d{2}(?:\.\d+)?)\s*-?\s*(?:"|”|″|''|inch|(?:plus )?[fq]hd|monitor)/i)?.[1]);
  if (!(size >= 14 && size <= 60)) return undefined;
  return size >= 26 ? "27-inch & larger" : size >= 23 ? "24-inch monitors" : "22-inch & smaller";
}

const seen = new Map<string, string | undefined>();

/** The item's type, or undefined when its name does not say. */
export function kindOf(p: Pick<Product, "name" | "categorySlug">): string | undefined {
  const key = `${p.categorySlug}|${p.name}`;
  if (seen.has(key)) return seen.get(key);
  if (seen.size > 5000) seen.clear();
  const scope = SCOPES.find(([c]) => c.test(p.categorySlug.replace(/-/g, " ")));
  const kind = scope && !scope[1].length ? monitorKind(p.name) : (scope?.[1] ?? GENERAL).find(([, is, not]) => is.test(p.name) && !not?.test(p.name))?.[0];
  seen.set(key, kind);
  return kind;
}

export const kindHref = (department: string, kind: string, category?: string) =>
  `/c/${department}?${category ? `category=${encodeURIComponent(category)}&` : ""}kind=${encodeURIComponent(kind)}`;
