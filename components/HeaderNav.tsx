import Link from "@/components/StoreLink";
import { type ReactNode, Suspense } from "react";

import { BusinessLink, CheckoutGate, HeaderEffects, HeaderSession, NavLink, TabBar } from "@/components/header/islands";
import { SearchSuggest } from "@/components/header/SearchSuggest";
import { SearchQuerySync } from "@/components/header/SearchQuerySync";
import { RecentSearches } from "@/components/header/RecentSearches";
import { MiniCart } from "@/components/header/MiniCart";

export interface NavDepartment {
  slug: string;
  name: string;
  href: string;
  blurb: string;
  count: number;
  countLabel: string;
  icon: ReactNode;
  categories: { href: string; name: string; count: number }[];
  featured?: { eyebrow: string; title: string; href: string; cta: string };
  /** Short name for the header bar, and whether it has its own button there (ERP → Settings → Online store). */
  navLabel: string;
  inBar: boolean;
  /** Group headings with their sub-links. A group with no links is a heading that links itself. */
  groups: {
    name: string;
    href: string;
    count: number;
    links: { href: string; name: string; count: number }[];
    /** A product photo for the heading (from the catalogue), and "12 in stock · from KES 8,500". */
    thumb?: ReactNode;
    meta?: string;
  }[];
  /** The panel's own headings when the department is one group: a picture tile per type of item (lib/kinds.ts). */
  tiles?: NavDepartment["groups"];
  /** Price ranges and, for laptops, what it's for: quick ways in that fill a panel with few groups. */
  shortcuts?: { title: string; links: { label: string; href: string }[] }[];
  /** The brands the department sells, most items first, each linking to the department filtered by it. */
  brands?: { name: string; href: string; count: number; logo?: string }[];
  /** One product to lead with when the ERP sets no feature: this week's best seller, else the best in stock. */
  topPick?: { href: string; name: string; brand: string; price: string; was?: string; label: string; thumb: ReactNode };
}

export interface NavText {
  searchStore: string;
  searchPlaceholder: string;
  /** Phones (the v2.2 mock): the same, without "software". */
  searchPlaceholderShort: string;
  home: string;
  openMenu: string;
  closeMenu: string;
  searchButton: string;
  saved: string;
  savedShort: string;
  yourAccount: string;
  /** The bell: "Notifications", and "Notifications, {n} new" when there are some. */
  updates: string;
  updatesNew: string;
  signIn: string;
  businessPortal: string;
  cartOne: string;
  cartMany: string;
  whatsapp: string;
  popular: string;
  recent: string;
  clearRecent: string;
  quickLinks: string;
  tabs: { home: string; shop: string; search: string; cart: string; account: string; deals: string; help: string };
  shopByDept: string;
  moreFromDeed: string;
  shop: string;
  seeAll: string;
  checkout: string;
  secure: string;
  menu: string;
  main: string;
  searchDialog: string;
  switchLabel: string;
  allCategories: string;
  departments: string;
  shopByBrand: string;
  viewProduct: string;
}

interface Props {
  logo: ReactNode;
  departments: NavDepartment[];
  links: { href: string; label: string; badge?: string }[];
  /** Offers at the right of the department row (Deals, Lipa Pole Pole, Trade-in). */
  offers: { href: string; label: string; badge?: string; icon: ReactNode }[];
  business: { href: string; label: string; icon: ReactNode };
  popularSearches: { label: string; href: string }[];
  campaign?: { label: string; href: string };
  icons: Record<"search" | "bars" | "close" | "chevDown" | "chevRight" | "arrow" | "whatsapp" | "home" | "grid" | "tag" | "help" | "cart" | "user" | "shield" | "heart" | "check" | "sliders" | "bell", ReactNode>;
  /** Phase 2 onwards: cart and account in the nav and tab bar. */
  commerce: boolean;
  whatsappHref: string;
  t: NavText;
  lang: "en" | "sw";
}

/**
 * Two-row header (A1.1, plan v2.2 · H1–H4), rendered on the server so it costs
 * almost no JavaScript (§17: ≤ 120 KB on first load).
 * Row 1: logo, search, For business, Sign in, Saved, Cart.
 * Row 2: All categories (every department; pointing at one shows its groups),
 * the departments the ERP puts in the bar under their short names (each opens
 * a full-width panel of group headings and sub-links), then the offers.
 * Panels are <details> elements that close each other; the phone menu is a
 * native popover (Esc and tapping outside close it); search suggestions open
 * while the search box has focus. "/" focuses search. The small client parts
 * are in header/islands.tsx.
 */
export function HeaderNav({ logo, departments, links, offers, business, popularSearches, campaign, icons, whatsappHref, commerce, t, lang }: Props) {
  // Language switch: remembers the choice and reopens the page you were on (the route reads the referrer).
  const other = lang === "sw" ? "en" : "sw";
  const switchHref = `/api/lang?to=${other}`;
  const bar = departments.filter((d) => d.inBar);

  const searchForm = (id: string) => (
    <form action={lang === "sw" ? "/sw/search" : "/search"} role="search">
      <label className="search-field">
        {icons.search}
        <span className="visually-hidden">{t.searchStore}</span>
        <input id={id} type="search" name="q" placeholder={t.searchPlaceholder} data-short={t.searchPlaceholderShort} autoComplete="off" enterKeyHint="search" />
      </label>
    </form>
  );

  // Group headings with their links. With photos (the bar panels), each heading leads with a product photo,
  // what's in stock and the lowest price; a heading with no links of its own becomes a tile that links itself.
  const deptLinks = (d: NavDepartment, rich = false) => (
    <div className={`hdr-cols${rich ? " hdr-cols-rich" : ""}`}>
      {(rich && d.tiles?.length ? d.tiles : d.groups).map((g) => (
        <div key={g.name} className={`hdr-grp${rich && !g.links.length ? " hdr-grp-tile" : ""}`}>
          {rich ? (
            <Link href={g.href} className="hdr-grp-head">
              <span className="hdr-grp-ph" aria-hidden="true">
                {g.thumb ?? d.icon}
              </span>
              <span className="hdr-grp-txt">
                <span className="hdr-h">{g.name}</span>
                {g.meta ? <span className="hdr-grp-meta">{g.meta}</span> : null}
              </span>
            </Link>
          ) : (
            <p className="hdr-h">{g.name}</p>
          )}
          {g.links.map((c) => (
            <Link key={c.href} href={c.href}>
              {c.name} <span>{c.count}</span>
            </Link>
          ))}
          {/* The department's own "See all" covers a lone group or one named like the department. */}
          {!rich && d.groups.length > 1 && g.name.toLowerCase() !== d.name.toLowerCase() && (g.links.length > 1 || !g.links.length) ? (
            <Link href={g.href} className="hdr-see">
              {t.seeAll.replace("{name}", g.name)}
            </Link>
          ) : null}
        </div>
      ))}
    </div>
  );

  const shortcutRows = (d: NavDepartment) =>
    (d.shortcuts ?? [])
      .filter((s) => s.links.length)
      .map((s) => (
        <div key={s.title} className="hdr-brands hdr-shortcuts">
          <p className="hdr-brands-h">{s.title}</p>
          <div className="hdr-brands-list">
            {s.links.map((l) => (
              <Link key={l.href} href={l.href} className="hdr-brand">
                {l.label}
              </Link>
            ))}
          </div>
        </div>
      ));

  const brandRow = (d: NavDepartment) =>
    d.brands && d.brands.length > 1 ? (
      <div className="hdr-brands">
        <p className="hdr-brands-h">{t.shopByBrand}</p>
        <div className="hdr-brands-list">
          {d.brands.map((b) => (
            <Link key={b.name} href={b.href} className="hdr-brand">
              {b.logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={b.logo} alt="" width={20} height={20} loading="lazy" />
              ) : null}
              {b.name}
              <span>{b.count}</span>
            </Link>
          ))}
        </div>
      </div>
    ) : null;

  const pickCard = (d: NavDepartment) =>
    d.topPick ? (
      <Link href={d.topPick.href} className="hdr-pick">
        <span className="hdr-pick-ph">{d.topPick.thumb}</span>
        <span className="hdr-pick-label">{d.topPick.label}</span>
        {d.topPick.brand ? <span className="hdr-pick-brand">{d.topPick.brand}</span> : null}
        <span className="hdr-pick-name">{d.topPick.name}</span>
        <span className="hdr-pick-price">
          <strong>{d.topPick.price}</strong>
          {d.topPick.was ? <s>{d.topPick.was}</s> : null}
        </span>
        <span className="text-link">
          {t.viewProduct} {icons.arrow}
        </span>
      </Link>
    ) : null;

  const checkoutHeader = (
    <div className="nav-wrap">
      <div className="container">
        <div className="nav nav-checkout">
          <Link href="/" className="nav-logo" aria-label={t.home} prefetch={false}>
            {logo}
          </Link>
          <span className="eyebrow" style={{ color: "var(--muted)" }}>
            {t.checkout}
          </span>
          <span className="nav-secure">
            {icons.shield} {t.secure}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <CheckoutGate checkout={checkoutHeader}>
      <div className="nav-wrap hdr-wrap">
        <HeaderEffects commerce={commerce} />
        {commerce ? <MiniCart icons={{ check: icons.check, close: icons.close }} /> : null}
        <header className="hdr">
          <div className="container hdr-r1">
            <Link href="/" className="nav-logo" aria-label={t.home} prefetch={false}>
              {logo}
            </Link>

            <div className="hdr-search">
              {searchForm("site-search")}
              {/* Phones: beside the search, opens every department and its categories (the All categories menu). */}
              <button type="button" className="hdr-browse-btn nav-menu-btn" popoverTarget="site-drawer" aria-label={t.allCategories}>
                {icons.sliders}
              </button>
              <div className="search-panel" role="group" aria-label={t.searchDialog}>
                <SearchSuggest inputId="site-search" />
                <RecentSearches label={t.recent} clearLabel={t.clearRecent} />
                <div className="search-popular">
                  <p className="eyebrow">{t.popular}</p>
                  <div className="chips">
                    {popularSearches.map((s) => (
                      <Link key={s.href} href={s.href} className="chip">
                        {s.label}
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <BusinessLink href={business.href} label={business.label} portalLabel={t.businessPortal} icon={business.icon} />

            <div className="nav-actions hdr-acts">
              <label htmlFor="site-search" className="btn btn-icon hdr-search-btn" aria-label={t.searchButton}>
                {icons.search}
              </label>
              {commerce ? (
                <HeaderSession
                  icons={{ user: icons.user, heart: icons.heart, cart: icons.cart, bell: icons.bell }}
                  t={{ account: t.tabs.account, yourAccount: t.yourAccount, signIn: t.signIn, saved: t.saved, savedShort: t.savedShort, cart: t.tabs.cart, cartOne: t.cartOne, cartMany: t.cartMany, updates: t.updates, updatesNew: t.updatesNew }}
                />
              ) : (
                <a className="btn btn-icon" href={whatsappHref} aria-label={t.whatsapp} rel="noopener">
                  {icons.whatsapp}
                </a>
              )}
            </div>
          </div>

          {/* Phones: the departments as a row of chips; All categories opens the menu. */}
          <nav className="hdr-chips" aria-label={t.departments}>
            <button type="button" className="hdr-chip hdr-chip-all nav-menu-btn" popoverTarget="site-drawer">
              {icons.bars}
              {t.allCategories}
            </button>
            {departments.map((d) => (
              <Link key={d.slug} href={d.href} className="hdr-chip">
                {d.icon}
                {d.navLabel}
              </Link>
            ))}
          </nav>

          <nav className="hdr-r2" aria-label={t.departments}>
            <div className="container hdr-bar">
              <details className="hdr-dd" name="hdr-menu">
                <summary className="hdr-dp hdr-all">
                  {icons.bars} {t.allCategories}
                </summary>
                <div className="hdr-all-wrap">
                  <div className="container">
                    <div className="mega">
                      <ul className="mega-depts">
                        {departments.map((d) => (
                          <li key={d.slug} className="mega-item">
                            <Link href={d.href} className="mega-dept">
                              <span className="dept-icon">{d.icon}</span>
                              {d.name}
                              <span className="chev">{icons.chevRight}</span>
                            </Link>
                            <div className="mega-panel">
                              <p className="hdr-title">{d.name}</p>
                              <p className="t-small t-muted">
                                {d.blurb}
                                {d.countLabel ? ` · ${d.countLabel}` : ""}
                              </p>
                              {d.groups.length ? deptLinks(d) : <div style={{ height: 18 }} />}
                              {shortcutRows(d)}
                              {brandRow(d)}
                              <Link href={d.href} className="text-link">
                                {t.seeAll.replace("{name}", d.name.toLowerCase())} {icons.arrow}
                              </Link>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </details>
              <span className="hdr-sep" aria-hidden="true" />
              {bar.map((d) => (
                <details key={d.slug} className="hdr-dd" name="hdr-menu">
                  <summary className="hdr-dp" data-href={d.href}>
                    <span className="hdr-dp-ic">{d.icon}</span>
                    {d.navLabel}
                    <span className="hdr-cv">{icons.chevDown}</span>
                  </summary>
                  <div className="hdr-panel" role="region" aria-label={d.name}>
                    <div className="container hdr-panel-in">
                      <div className="hdr-intro">
                        <p className="hdr-title">{d.name}</p>
                        {d.blurb ? <p>{d.blurb}</p> : null}
                        <Link href={d.href} className="text-link">
                          {t.seeAll.replace("{name}", d.name)} {icons.arrow}
                        </Link>
                      </div>
                      <div className="hdr-main">
                        {deptLinks(d, true)}
                        {shortcutRows(d)}
                        {brandRow(d)}
                      </div>
                      {d.featured ? (
                        <Link href={d.featured.href} className="mega-feature" style={{ textDecoration: "none" }}>
                          <span className="eyebrow">{d.featured.eyebrow}</span>
                          <p>{d.featured.title}</p>
                          <span className="text-link">
                            {d.featured.cta} {icons.arrow}
                          </span>
                        </Link>
                      ) : (
                        pickCard(d)
                      )}
                    </div>
                  </div>
                </details>
              ))}
              <div className="hdr-offers">
                {offers.length ? <span className="hdr-sep" aria-hidden="true" /> : null}
                {offers.map((l) => (
                  <NavLink key={l.href} href={l.href} className="hdr-dp">
                    <span className="hdr-off-ic">{l.icon}</span>
                    {l.label}
                    {l.badge ? <span className="badge badge-sale">{l.badge}</span> : null}
                  </NavLink>
                ))}
              </div>
            </div>
          </nav>
        </header>
        <div className="hdr-dim" aria-hidden="true" />
        <Suspense fallback={null}>
          <SearchQuerySync />
        </Suspense>

        <TabBar
          commerce={commerce}
          icons={{ home: icons.home, grid: icons.grid, search: icons.search, cart: icons.cart, user: icons.user, tag: icons.tag, help: icons.help }}
          t={{ label: t.quickLinks, ...t.tabs }}
        />

        <div id="site-drawer" className="drawer" popover="auto" role="dialog" aria-label={t.menu}>
          <div className="drawer-head">
            <Link href="/" aria-label={t.home} prefetch={false}>
              {logo}
            </Link>
            <button type="button" className="btn btn-icon" aria-label={t.closeMenu} popoverTarget="site-drawer" popoverTargetAction="hide">
              {icons.close}
            </button>
          </div>
          {searchForm("drawer-search")}
          {campaign ? (
            <Link href={campaign.href} className="btn btn-secondary btn-block" style={{ marginTop: 12, justifyContent: "space-between" }}>
              {campaign.label} {icons.arrow}
            </Link>
          ) : null}
          <p className="eyebrow">{t.shopByDept}</p>
          <ul className="drawer-list">
            {departments.map((d) => (
              <li key={d.slug}>
                <details className="drawer-dept" name="drawer-dept">
                  <summary>
                    <span className="mega-dept" style={{ padding: 0, minHeight: 0, width: "auto" }}>
                      <span className="dept-icon">{d.icon}</span>
                    </span>
                    {d.name}
                    <span className="chev hdr-cv">{icons.chevDown}</span>
                  </summary>
                  <div className="drawer-groups">
                    {deptLinks(d)}
                    <Link href={d.href} className="hdr-see">
                      {t.seeAll.replace("{name}", d.name)} {icons.arrow}
                    </Link>
                  </div>
                </details>
              </li>
            ))}
          </ul>
          <a className="btn btn-outline btn-block" href={switchHref} hrefLang={other} style={{ marginTop: 12 }}>
            {t.switchLabel}
          </a>
          <p className="eyebrow">{t.moreFromDeed}</p>
          <ul className="drawer-list">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href}>
                  {l.label}
                  {l.badge ? <span className="badge badge-sale">{l.badge}</span> : null}
                  <span className="chev">{icons.chevRight}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </CheckoutGate>
  );
}
