import Link from "next/link";

import { signOut } from "@/app/[lang]/sign-in/actions";
import { getRequestLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: {
    tabs: { "/account": "Overview", "/account/orders": "Orders", "/account/saved": "Saved", "/account/devices": "Devices", "/account/warranty": "Warranty", "/account/billing": "Billing", "/account/repairs": "Repairs", "/account/returns": "Returns", "/account/support": "Support", "/account/reviews": "Reviews", "/account/lipa-pole-pole": "Lipa Pole Pole", "/account/trade-ins": "Trade-ins", "/account/profile": "Profile" },
    since: (y: number) => `My account · since ${y}`,
    hi: (name: string) => `Hi, ${name}.`,
    hiThere: "Hi there.",
    nav: "Account",
    signOut: "Sign out",
  },
  sw: {
    tabs: { "/account": "Muhtasari", "/account/orders": "Oda", "/account/saved": "Vilivyohifadhiwa", "/account/devices": "Vifaa", "/account/warranty": "Dhamana", "/account/billing": "Malipo", "/account/repairs": "Matengenezo", "/account/returns": "Kurudisha", "/account/support": "Msaada", "/account/reviews": "Maoni", "/account/lipa-pole-pole": "Lipa Pole Pole", "/account/trade-ins": "Kubadilisha", "/account/profile": "Wasifu" },
    since: (y: number) => `Akaunti yangu · tangu ${y}`,
    hi: (name: string) => `Habari, ${name}.`,
    hiThere: "Habari.",
    nav: "Akaunti",
    signOut: "Toka",
  },
});

/** Account header (A3.1): greeting and tabs. */
export function AccountHeader({ name, since, current }: { name: string | null; since: Date; current: string }) {
  const t = T[getRequestLang()];
  return (
    <header className="account-head">
      <div>
        <p className="eyebrow">{t.since(since.getFullYear())}</p>
        <h1 className="t-display account-hi">{name ? t.hi(name) : t.hiThere}</h1>
      </div>
      <nav className="segmented-links account-tabs" aria-label={t.nav}>
        {Object.entries(t.tabs).map(([href, label]) => (
          <Link key={href} href={href} className={current === href ? "is-selected" : ""} aria-current={current === href ? "page" : undefined}>
            {label}
          </Link>
        ))}
        <form action={signOut} style={{ display: "contents" }}>
          <button type="submit" className="link-btn" style={{ padding: "0 14px" }}>
            {t.signOut}
          </button>
        </form>
      </nav>
    </header>
  );
}
