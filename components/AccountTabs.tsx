import Link from "next/link";

import { signOut } from "@/app/[lang]/sign-in/actions";

const TABS = [
  { href: "/account", label: "Overview" },
  { href: "/account/orders", label: "Orders" },
  { href: "/account/saved", label: "Saved" },
  { href: "/account/devices", label: "Devices" },
  { href: "/account/warranty", label: "Warranty" },
  { href: "/account/billing", label: "Billing" },
  { href: "/account/returns", label: "Returns" },
  { href: "/account/reviews", label: "Reviews" },
  { href: "/account/lipa-pole-pole", label: "Lipa Pole Pole" },
  { href: "/account/trade-ins", label: "Trade-ins" },
  { href: "/account/profile", label: "Profile" },
];

/** Account header (A3.1): greeting and tabs. */
export function AccountHeader({ name, since, current }: { name: string | null; since: Date; current: string }) {
  return (
    <header className="account-head">
      <div>
        <p className="eyebrow">My account · since {since.getFullYear()}</p>
        <h1 className="t-display account-hi">{name ? `Hi, ${name}.` : "Hi there."}</h1>
      </div>
      <nav className="segmented-links account-tabs" aria-label="Account">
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
