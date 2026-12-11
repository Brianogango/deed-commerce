"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { AccountNavFocus } from "@/components/AccountNavFocus";

export type BizNavItem = { href: string; label: string; icon: React.ReactNode; badge?: number };

/**
 * The portal's menu, built like the store's account menu so the two read as one
 * site: a grouped sidebar on wide screens, one swipeable row of pills on phones.
 */
export function BizNav({ groups, footer }: { groups: { label: string; items: BizNavItem[] }[]; footer?: React.ReactNode }) {
  const path = usePathname();
  const items = groups.flatMap((g) => g.items);
  // Only the most specific match is current, so /b/requests/new doesn't also light up Requests.
  const current = items
    .filter((i) => (i.href === "/b" ? path === "/b" : path === i.href || path.startsWith(i.href + "/")))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav className="account-nav" aria-label="Business portal" id="account-nav">
      {groups.map((g) => (
        <div key={g.label || "overview"} className="account-nav-group" role="group" aria-label={g.label || undefined}>
          {g.label ? (
            <p className="account-nav-label" aria-hidden="true">
              {g.label}
            </p>
          ) : null}
          {g.items.map((i) => (
            <Link key={i.href} href={i.href} className="account-nav-link" aria-current={i.href === current ? "page" : undefined}>
              {i.icon}
              <span>{i.label}</span>
              {i.badge ? <span className="chip-count">{i.badge}</span> : null}
            </Link>
          ))}
        </div>
      ))}
      {footer}
      <AccountNavFocus />
    </nav>
  );
}
