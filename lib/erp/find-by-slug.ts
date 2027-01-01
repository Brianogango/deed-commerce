import type { Product } from "./types";

/**
 * The product at an address. An address is the name followed by part of the item's id, so renaming an item in
 * the ERP changes it; the id part still finds the item when the name part is out of date, and the page then
 * sends the visitor on to the new address. Only when that points to one product, never a guess between two.
 */
export function findBySlug(products: Product[], slug: string): Product | null {
  const exact = products.find((p) => p.slug === slug);
  if (exact) return exact;
  const tail = slug.split("-").at(-1) ?? "";
  if (!slug.includes("-") || !/^(?:[0-9a-f]{6}|(?=.*\d)[a-z0-9]{5,12})$/.test(tail)) return null;
  const same = products.filter((p) => p.slug.endsWith(`-${tail}`));
  return same.length === 1 ? same[0]! : null;
}
