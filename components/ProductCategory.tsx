import Link from "next/link";

import type { Product } from "@/lib/erp/types";
import type { Lang } from "@/lib/i18n";

/**
 * Where a product sits in the store, by Save and Compare on its page: "Category: Networking › Cables".
 * The department is the category and the ERP's category the sub-category; one name when they are the same.
 */
export function ProductCategory({ product, department, lang }: { product: Product; department?: { name: string; slug: string }; lang: Lang }) {
  const same = department?.name.trim().toLowerCase() === product.categoryName.trim().toLowerCase();
  return (
    <span className="pdp-category">
      {lang === "sw" ? "Aina: " : "Category: "}
      {department ? <Link href={`/c/${department.slug}`}>{department.name}</Link> : null}
      {department && !same ? <span aria-hidden="true"> › </span> : null}
      {!same ? <Link href={`/c/${product.departmentSlug}?category=${product.categorySlug}`}>{product.categoryName}</Link> : null}
    </span>
  );
}
