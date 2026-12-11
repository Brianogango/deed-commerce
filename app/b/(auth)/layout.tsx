import type { Metadata } from "next";

import { BizShell } from "@/components/business/BizShell";

export const metadata: Metadata = { title: "Deed Business", robots: { index: false } };

/** Sign-in, registration and password pages, inside the store's header and footer. */
export default function BizAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <BizShell>
      <div className="container biz-auth">{children}</div>
    </BizShell>
  );
}
