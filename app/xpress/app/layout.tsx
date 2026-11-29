import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { Icon } from "@/components/Icon";

export const metadata: Metadata = { title: "Deed Xpress agent", robots: { index: false } };

/** The agent app (A5): a mobile web app with its own header and tab bar. */
export default function AgentLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="agent-app">
      <header className="agent-head container">
        <Link href="/xpress/app" className="agent-brand" aria-label="Deed Xpress agent home">
          <Image src="/brand/deed-mark-navy.png" alt="Deed" width={559} height={329} sizes="56px" style={{ height: 26, width: "auto" }} />
          <span>
            <strong>Xpress</strong>
            <small>Agent</small>
          </span>
        </Link>
      </header>
      <div className="container agent-body">{children}</div>
      <nav className="agent-tabs" aria-label="Agent">
        <Link href="/xpress/app">
          <Icon name="house" />
          <span>Home</span>
        </Link>
        <Link href="/xpress/app/parcels">
          <Icon name="box-open" />
          <span>Parcels</span>
        </Link>
        <Link href="/xpress/app/scan">
          <Icon name="magnifying-glass" />
          <span>Scan</span>
        </Link>
      </nav>
    </div>
  );
}
