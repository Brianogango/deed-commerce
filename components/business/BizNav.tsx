"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function BizNav({
  items,
  head,
  footer,
}: {
  /** Shown above the links: the company. */
  head?: React.ReactNode;
  items: { href: string; label: string; badge?: number; external?: boolean }[];
  /** Shown after the links, e.g. Sign out. */
  footer?: React.ReactNode;
}) {
  const path = usePathname();
  // Only the most specific match is current, so /b/requests/new doesn't also light up Requests.
  const matches = items.filter((i) =>
    i.href === "/b"
      ? path === "/b"
      : path === i.href || path.startsWith(i.href + "/"),
  );
  const current = matches.sort((a, b) => b.href.length - a.href.length)[0]
    ?.href;
  return (
    <nav className="biz-nav card" aria-label="Business portal">
      {head}
      <ul>
        {items.map((i) => {
          const active = i.href === current;
          return (
            <li key={i.href}>
              <Link href={i.href} aria-current={active ? "page" : undefined}>
                {i.label}
                {i.external ? " ↗" : ""}
                {i.badge ? <span className="chip-count">{i.badge}</span> : null}
              </Link>
            </li>
          );
        })}
        {footer ? <li className="biz-nav-foot">{footer}</li> : null}
      </ul>
    </nav>
  );
}
