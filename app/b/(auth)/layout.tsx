import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = { title: "Deed Business", robots: { index: false } };

export default function BizAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="biz-app biz-auth">
      <header className="container biz-auth-head">
        <Link href="/business" className="biz-brand">
          <Image src="/brand/deed-mark-navy.png" alt="Deed" width={559} height={329} sizes="56px" style={{ height: 26, width: "auto" }} />
          <span>
            <strong>Deed Business</strong>
          </span>
        </Link>
      </header>
      <div className="container">{children}</div>
    </div>
  );
}
