import "server-only";

import { currentPrice, isSoldOut } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import { splitListingId } from "@/lib/erp/from-erp";
import type { Product } from "@/lib/erp/types";

/**
 * What a company can buy on Deed Business: everything on the store that can be
 * bought now, at the store's own price. There are no contract prices; a
 * discount, when Deed gives one, comes on a quotation for that purchase.
 */
export interface BusinessItem {
  /** The store listing (a renewed unit has its own). */
  productId: string;
  /** The ERP product the order line is for. */
  erpProductId: string;
  name: string;
  category: string;
  price: number;
}

export function businessItem(p: Product): BusinessItem | null {
  const price = currentPrice(p);
  if (price <= 0 || isSoldOut(p)) return null;
  const specs = p.keySpecs.filter(Boolean).join(" · ");
  return { productId: p.id, erpProductId: splitListingId(p.id).productId, name: specs && !p.name.includes(specs) ? `${p.name} · ${specs}` : p.name, category: p.categoryName || "Other", price };
}

export async function businessCatalogue(): Promise<BusinessItem[]> {
  return (await getProducts())
    .map(businessItem)
    .filter((i): i is BusinessItem => i !== null)
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
}
