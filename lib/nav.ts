/** Where a department lives on the store. */
export function departmentHref(slug: string, kind: "products" | "services"): string {
  return kind === "services" ? "/services" : `/c/${slug}`;
}
