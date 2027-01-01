import Link from "@/components/StoreLink";
import { SubmitButton } from "@/components/SubmitButton";

import { signOut } from "@/app/[lang]/sign-in/actions";
import { getRequestLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

import { AccountNavFocus } from "./AccountNavFocus";
import { Icon } from "./Icon";

type Href =
  | "/account"
  | "/account/orders"
  | "/account/saved"
  | "/account/reviews"
  | "/account/devices"
  | "/account/warranty"
  | "/account/repairs"
  | "/account/returns"
  | "/account/support"
  | "/account/billing"
  | "/account/lipa-pole-pole"
  | "/account/trade-ins"
  | "/account/profile"
  | "/account/notifications";

/** Sections of the account, grouped as on the plan's account map (A3.1). The first group has no heading. */
const GROUPS: { key: "" | "shopping" | "care" | "payments" | "settings"; items: { href: Href; icon: string }[] }[] = [
  { key: "", items: [{ href: "/account", icon: "house" }, { href: "/account/notifications", icon: "bell" }] },
  { key: "shopping", items: [{ href: "/account/orders", icon: "box-open" }, { href: "/account/saved", icon: "heart" }, { href: "/account/reviews", icon: "star" }] },
  {
    key: "care",
    items: [
      { href: "/account/devices", icon: "laptop" },
      { href: "/account/warranty", icon: "shield-halved" },
      { href: "/account/repairs", icon: "screwdriver-wrench" },
      { href: "/account/returns", icon: "rotate-left" },
      { href: "/account/support", icon: "headset" },
    ],
  },
  { key: "payments", items: [{ href: "/account/billing", icon: "credit-card" }, { href: "/account/lipa-pole-pole", icon: "piggy-bank" }, { href: "/account/trade-ins", icon: "arrow-right-arrow-left" }] },
  { key: "settings", items: [{ href: "/account/profile", icon: "user" }] },
];

const T = texts({
  en: {
    tabs: { "/account": "Overview", "/account/orders": "Orders", "/account/saved": "Saved", "/account/devices": "Devices", "/account/warranty": "Warranty", "/account/billing": "Billing", "/account/repairs": "Repairs", "/account/returns": "Returns", "/account/support": "Support", "/account/reviews": "Reviews", "/account/lipa-pole-pole": "Lipa Pole Pole", "/account/trade-ins": "Trade-ins", "/account/profile": "Profile", "/account/notifications": "Notifications" },
    groups: { "": "", shopping: "Shopping", care: "Devices & care", payments: "Payments", settings: "Settings" },
    since: (y: number) => `My account · since ${y}`,
    hi: (name: string) => `Hi, ${name}.`,
    hiThere: "Hi there.",
    nav: "Account",
    signOut: "Sign out",
  },
  sw: {
    tabs: { "/account": "Muhtasari", "/account/orders": "Oda", "/account/saved": "Vilivyohifadhiwa", "/account/devices": "Vifaa", "/account/warranty": "Dhamana", "/account/billing": "Malipo", "/account/repairs": "Matengenezo", "/account/returns": "Kurudisha", "/account/support": "Msaada", "/account/reviews": "Maoni", "/account/lipa-pole-pole": "Lipa Pole Pole", "/account/trade-ins": "Kubadilisha", "/account/profile": "Wasifu", "/account/notifications": "Taarifa" },
    groups: { "": "", shopping: "Ununuzi", care: "Vifaa na huduma", payments: "Malipo", settings: "Mipangilio" },
    since: (y: number) => `Akaunti yangu · tangu ${y}`,
    hi: (name: string) => `Habari, ${name}.`,
    hiThere: "Habari.",
    nav: "Akaunti",
    signOut: "Toka",
  },
});

/**
 * Account header (A3.1): the greeting and the account's navigation. It renders
 * as two siblings so the page's container can lay them out: a grouped sidebar
 * beside the page on wide screens, a swipeable row of pills above it on phones.
 */
export function AccountHeader({ name, since, current }: { name: string | null; since: Date; current: string }) {
  const t = T[getRequestLang()];
  return (
    <>
      <header className="account-head">
        <p className="eyebrow">{t.since(since.getFullYear())}</p>
        <h1 className="t-display account-hi">{name ? t.hi(name) : t.hiThere}</h1>
      </header>
      <nav className="account-nav" aria-label={t.nav} id="account-nav">
        {GROUPS.map((g) => (
          <div key={g.key || "overview"} className="account-nav-group" role="group" aria-label={g.key ? t.groups[g.key] : undefined}>
            {g.key ? (
              <p className="account-nav-label" aria-hidden="true">
                {t.groups[g.key]}
              </p>
            ) : null}
            {g.items.map((i) => (
              <Link key={i.href} href={i.href} className="account-nav-link" aria-current={current === i.href ? "page" : undefined}>
                <Icon name={i.icon} />
                <span>{t.tabs[i.href]}</span>
              </Link>
            ))}
          </div>
        ))}
        <form action={signOut} className="account-nav-signout">
          <SubmitButton className="account-nav-link">
            <Icon name="arrow-left" />
            <span>{t.signOut}</span>
          </SubmitButton>
        </form>
        <AccountNavFocus />
      </nav>
    </>
  );
}
