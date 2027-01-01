import Link from "@/components/StoreLink";

import { kindHref, kindOf } from "@/lib/kinds";
import type { Product } from "@/lib/erp/types";
import type { Lang } from "@/lib/i18n";

/**
 * Where a product sits in the store, by Save and Compare on its page: "Category: Networking › Access points".
 * Department, the ERP's category when it has another name, then the type of item (lib/kinds.ts).
 */
export function ProductCategory({ product, department, lang }: { product: Product; department?: { name: string; slug: string }; lang: Lang }) {
  const same = department?.name.trim().toLowerCase() === product.categoryName.trim().toLowerCase();
  const kind = product.departmentSlug === department?.slug ? kindOf(product) : undefined;
  return (
    <span className="pdp-category">
      {lang === "sw" ? "Aina: " : "Category: "}
      {department ? <Link href={`/c/${department.slug}`}>{department.name}</Link> : null}
      {department && !same ? <span aria-hidden="true"> › </span> : null}
      {!same ? <Link href={`/c/${product.departmentSlug}?category=${product.categorySlug}`}>{product.categoryName}</Link> : null}
      {kind ? (
        <>
          <span aria-hidden="true"> › </span>
          <Link href={kindHref(product.departmentSlug, kind)}>{kind}</Link>
        </>
      ) : null}
    </span>
  );
}
