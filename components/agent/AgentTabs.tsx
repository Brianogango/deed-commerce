"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** The agent app's tab bar (A5): Home, Sell, Parcels, Earnings, More. */
export function AgentTabs({ icons }: { icons: Record<"home" | "sell" | "parcels" | "earnings" | "more", ReactNode> }) {
  const path = usePathname();
  const tabs = [
    { href: "/xpress/app", label: "Home", icon: icons.home, match: (p: string) => p === "/xpress/app" },
    { href: "/xpress/app/sell", label: "Sell", icon: icons.sell, match: (p: string) => p.startsWith("/xpress/app/sell") },
    { href: "/xpress/app/parcels", label: "Parcels", icon: icons.parcels, match: (p: string) => p.startsWith("/xpress/app/parcels") || p.startsWith("/xpress/app/scan") },
    { href: "/xpress/app/earnings", label: "Earnings", icon: icons.earnings, match: (p: string) => p.startsWith("/xpress/app/earnings") },
    { href: "/xpress/app/more", label: "More", icon: icons.more, match: (p: string) => ["/xpress/app/more", "/xpress/app/training", "/xpress/app/leads"].some((x) => p.startsWith(x)) },
  ];
  return (
    <nav className="agent-tabs" aria-label="Agent">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} aria-current={t.match(path) ? "page" : undefined}>
          {t.icon}
          <span>{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}
