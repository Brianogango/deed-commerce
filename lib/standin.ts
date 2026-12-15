import type { Product, ProductImage } from "@/lib/erp/types";
import { productKind } from "@/lib/key-features";

/** Every product page shows at least this many images. */
export const MIN_IMAGES = 3;

const STANDIN_PREFIX = "/standin/";

type Kind = "laptop" | "desktop" | "monitor" | "printer" | "software" | "ups" | "network" | "part";

const BY_DEPARTMENT: Record<string, Kind> = {
  laptops: "laptop",
  "desktops-monitors": "desktop",
  printers: "printer",
  "printers-scanners": "printer",
  software: "software",
  ups: "ups",
  networking: "network",
};

/**
 * Which illustration fits, from the category and name. null when none does: a sleeve, a speaker, a
 * cable or a motherboard is not a RAM stick, so it gets a plain "photo coming soon" panel instead of a
 * drawing of something else.
 */
function kindOf(product: Product): Kind | null {
  const category = product.categoryName.toLowerCase();
  const name = product.name.toLowerCase();
  const text = `${category} ${name}`;
  // What the product is comes first: a monitor "with USB hub" or "integrated speakers" is still a monitor.
  const kind = productKind(product);
  if (kind === "monitor") return "monitor";
  if (kind === "printer") return "printer";
  // Accessories and parts "for laptops" aren't laptops; a UPS filed under Laptops isn't one either.
  if (/\b(ups|uninterrupt\w*|surge)\b/.test(text)) return "ups";
  // A laptop's or desktop's name may mention its SSD or charger; anything else is judged by its name too.
  const computer = /laptop|notebook|desktop/.test(category) && !/accessor|part|spare/.test(category);
  if (!computer && OTHER_THINGS.test(name)) return null;
  if (/accessor|part|spare|ssd|batter|charger|adapter|cable|bag|sleeve|mouse|keyboard|storage/.test(category)) {
    return /\b(ram|dimm|so-?dimm|ddr[345])\b|memory/.test(text) ? "part" : null;
  }
  if (/monitor/.test(category)) return "monitor";
  if (/network/.test(category)) return "network";
  if (/printer/.test(category)) return "printer";
  if (/desktop/.test(category)) return "desktop";
  if (/laptop/.test(category)) return "laptop";
  return BY_DEPARTMENT[product.departmentSlug] ?? null;
}

/** Things no illustration shows, whatever category they're filed under. */
const OTHER_THINGS = /\b(bags?|sleeves?|backpacks?|speakers?|headphones?|earphones?|headsets?|cables?|cords?|chargers?|adapters?|ssd|hdd|hard drive|flash|motherboard|mainboard|ink|toner|cartridges?|starlink|kaspersky|antivirus|webcam|hub)\b/;

const PLACEHOLDER_ICONS: [RegExp, string][] = [
  [/\b(bag|sleeve|backpack|case)\b/, "briefcase"],
  [/\b(speakers?|headphones?|earphones?|headset|microphone)\b/, "headphones"],
  [/\b(cables?|cords?|adapters?|chargers?|plug|hub)\b/, "plug"],
  [/\b(ssd|hdd|hard drive|nvme|flash)\b/, "hard-drive"],
  [/\b(motherboard|mainboard|processor|cpu|chip)\b/, "microchip"],
  [/\b(ink|toner|cartridge)\b/, "droplet"],
  [/\b(kaspersky|antivirus|security suite|eset|norton|mcafee)\b/, "shield-halved"],
  [/\b(starlink|router|wi-?fi|dish|switch)\b/, "network-wired"],
  [/\b(mouse|keyboard)\b/, "keyboard"],
  [/\b(ram|memory)\b/, "memory"],
];

/** The icon on a product's "photo coming soon" panel, from what its name says it is; undefined: the department's. */
export function placeholderIcon(product: Product): string | undefined {
  // Its kind decides before any word in its name ("Monitor … USB Hub" is not a plug).
  const kind = productKind(product);
  if (kind === "monitor") return "desktop";
  if (kind === "printer") return "print";
  const name = product.name.toLowerCase();
  return PLACEHOLDER_ICONS.find(([re]) => re.test(name))?.[1];
}

/** A photo from the ERP's catalogue photo pack: the model, not a particular unit. */
export function isModelPhoto(image: ProductImage): boolean {
  return /\/catalog-photos\//.test(image.url);
}

export function isStandin(image: ProductImage): boolean {
  return image.url.startsWith(STANDIN_PREFIX);
}

/**
 * The images to show for a product: its own photos, then labelled illustrations
 * ("Illustration · photo coming soon") up to MIN_IMAGES while the ERP has fewer
 * real photos, when an illustration of that kind of thing exists (otherwise none). Display only: feeds and structured data keep product.images, so
 * search engines never receive an illustration as a product photo.
 */
export function displayImages(product: Product): ProductImage[] {
  const real = product.images;
  if (real.length >= MIN_IMAGES) return real;
  const kind = kindOf(product);
  if (!kind) return real;
  const standins = Array.from({ length: MIN_IMAGES - real.length }, (_, i) => ({
    url: `${STANDIN_PREFIX}${kind}-${((real.length + i) % MIN_IMAGES) + 1}.svg`,
    alt: `${product.name}: illustration, photo coming soon`,
    width: 1000,
    height: 800,
  }));
  return [...real, ...standins];
}
