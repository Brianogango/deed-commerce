import Link from "next/link";

import { signOut } from "@/app/sign-in/actions";

const TABS = [
  { href: "/account", label: "Overview" },
  { href: "/account/orders", label: "Orders" },
  { href: "/account/profile", label: "Profile" },
];

/** Account header (A3.1): greeting and tabs. Devices, warranty, billing and returns join in the next Phase 2 step. */
export function AccountHeader({ name, since, current }: { name: string | null; since: Date; current: string }) {
  return (
    <header className="account-head">
      <div>
        <p className="eyebrow">My account · since {since.getFullYear()}</p>
        <h1 className="t-display account-hi">{name ? `Hi, ${name}.` : "Hi there."}</h1>
      </div>
      <nav className="segmented-links" aria-label="Account">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} className={current === t.href ? "is-selected" : ""} aria-current={current === t.href ? "page" : undefined}>
            {t.label}
          </Link>
        ))}
        <form action={signOut} style={{ display: "contents" }}>
          <button type="submit" className="link-btn" style={{ padding: "0 14px" }}>
            Sign out
          </button>
        </form>
      </nav>
    </header>
  );
}
