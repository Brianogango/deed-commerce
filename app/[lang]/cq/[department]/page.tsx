import type { Metadata } from "next";

import { DepartmentView, departmentMetadata } from "@/components/DepartmentView";

// A department with filters in its address (/c/laptops?brand=hp&sort=price). Shoppers never see "cq":
// proxy.ts sends a department address that carries a query here, and a plain one to the cached page
// (app/[lang]/c/[department]). Made per visit, because it reads the query.
export const dynamic = "force-dynamic";

export function generateMetadata({ params }: PageProps<"/[lang]/cq/[department]">): Promise<Metadata> {
  return departmentMetadata(params);
}

export default async function FilteredDepartmentPage({ params, searchParams }: PageProps<"/[lang]/cq/[department]">) {
  return <DepartmentView params={params} filters={await searchParams} />;
}
