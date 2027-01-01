import type { Metadata } from "next";

import { BudgetLanding, budgetMetadata } from "@/components/BudgetLanding";

// The same for every visitor: cached, and refreshed when the catalogue changes (see app/[lang]/layout.tsx).
export const revalidate = 60;

export async function generateMetadata({ params }: PageProps<"/[lang]/laptops-under-30000">): Promise<Metadata> {
  return budgetMetadata(30000, (await params).lang);
}

export default function Page() {
  return <BudgetLanding max={30000} />;
}
