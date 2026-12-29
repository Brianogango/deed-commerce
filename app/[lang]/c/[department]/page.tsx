import type { Metadata } from "next";

import { DepartmentView, departmentMetadata } from "@/components/DepartmentView";

// The plain address of a department (/c/laptops): the same for every visitor, so it is made once and
// served from the cache, refreshed at most once a minute and at once when the ERP reports a change.
// It must never read the address's query: a filtered address (/c/laptops?brand=hp) is sent by proxy.ts
// to app/[lang]/cq/[department], which is made per visit.
export const revalidate = 60;

// Made on first visit and then cached (see app/[lang]/layout.tsx): the build needs no ERP.
export function generateStaticParams() {
  return [];
}

export function generateMetadata({ params }: PageProps<"/[lang]/c/[department]">): Promise<Metadata> {
  return departmentMetadata(params);
}

export default function DepartmentPage({ params }: PageProps<"/[lang]/c/[department]">) {
  return <DepartmentView params={params} filters={{}} />;
}
