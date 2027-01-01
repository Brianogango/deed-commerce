import type { Metadata } from "next";

import { BudgetLanding, budgetMetadata } from "@/components/BudgetLanding";

// The same for every visitor: cached, and refreshed when the catalogue changes (see app/[lang]/layout.tsx).
export const revalidate = 60;

export async function generateMetadata({ params }: PageProps<"/[lang]/laptops-under-20000">): Promise<Metadata> {
  return budgetMetadata(20000, (await params).lang);
}

export default function Page() {
  return <BudgetLanding max={20000} />;
}
