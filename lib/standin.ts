import type { Product, ProductImage } from "@/lib/erp/types";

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

/** Departments like "other" hold mixed categories, so the category name decides. */
function kindOf(product: Product): Kind {
  const category = product.categoryName.toLowerCase();
  const name = product.name.toLowerCase();
  // Accessories and parts "for laptops" aren't laptops; a UPS filed under Laptops isn't one either.
  if (/\b(ups|uninterrupt\w*|surge)\b/.test(`${category} ${name}`)) return "ups";
  if (/accessor|part|ram|ssd|memory|batter|charger|adapter|cable|bag|sleeve|mouse|keyboard/.test(category)) return "part";
  if (/monitor/.test(category)) return "monitor";
  if (/network/.test(category)) return "network";
  if (/printer/.test(category)) return "printer";
  if (/desktop/.test(category)) return "desktop";
  if (/laptop/.test(category)) return "laptop";
  return BY_DEPARTMENT[product.departmentSlug] ?? "part";
}

export function isStandin(image: ProductImage): boolean {
  return image.url.startsWith(STANDIN_PREFIX);
}

/**
 * The images to show for a product: its own photos, then labelled illustrations
 * ("Illustration · photo coming soon") up to MIN_IMAGES while the ERP has fewer
 * real photos. Display only: feeds and structured data keep product.images, so
 * search engines never receive an illustration as a product photo.
 */
export function displayImages(product: Product): ProductImage[] {
  const real = product.images;
  if (real.length >= MIN_IMAGES) return real;
  const kind = kindOf(product);
  const standins = Array.from({ length: MIN_IMAGES - real.length }, (_, i) => ({
    url: `${STANDIN_PREFIX}${kind}-${((real.length + i) % MIN_IMAGES) + 1}.svg`,
    alt: `${product.name}: illustration, photo coming soon`,
    width: 1000,
    height: 800,
  }));
  return [...real, ...standins];
}
