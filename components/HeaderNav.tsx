"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";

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
  groups: { name: string; href: string; count: number; links: { href: string; name: string; count: number }[] }[];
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
  icons: Record<"search" | "bars" | "close" | "chevDown" | "chevRight" | "arrow" | "whatsapp" | "home" | "grid" | "tag" | "help" | "cart" | "user" | "shield" | "heart", ReactNode>;
  /** Phase 2 onwards: cart and account in the nav and tab bar. */
  commerce: boolean;
  whatsappHref: string;
  /** Interface text in the page's language (strings only: this is a client component). */
  t: NavText;
  lang: "en" | "sw";
}

export interface NavText {
  searchStore: string;
  searchPlaceholder: string;
  home: string;
  openMenu: string;
  closeMenu: string;
  searchButton: string;
  saved: string;
  savedShort: string;
  yourAccount: string;
  signIn: string;
  cartOne: string;
  cartMany: string;
  whatsapp: string;
  popular: string;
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
}

/** The page's address without the language prefix, whichever form the router reports. */
function plainPath(p: string): string {
  const m = p.match(/^\/(en|sw)(\/.*)?$/);
  return m ? m[2] || "/" : p;
}

/** "all" is All categories; "d:<slug>" is one department's panel. */
type Open = "none" | "all" | "search" | "drawer" | `d:${string}`;

/**
 * Two-row header (A1.1, plan v2.2 · H1–H4).
 * Row 1: logo, search, For business, Sign in, Saved, Cart.
 * Row 2: All categories (every department, pointing at one shows its groups),
 * the departments the ERP puts in the bar under their short names (each opens
 * a full-width panel of group headings and sub-links), then the offers.
 * "/" focuses search. On phones row 2 folds into the menu drawer, where each
 * department opens to its groups, and the floating tab bar sits under the thumb
 * (§14.3). Esc or a click outside closes whatever is open.
 *
 * The tab bar hides on product pages, where the buy bar takes its place (A1.3).
 * From Phase 2 the tab bar reads Home · Shop · Search · Cart · Account.
 */
export function HeaderNav({ logo, departments, links, offers, business, popularSearches, campaign, icons, whatsappHref, commerce, t, lang }: Props) {
  const [open, setOpen] = useState<Open>("none");
  const [active, setActive] = useState(departments[0]?.slug ?? "");
  const pathname = plainPath(usePathname());
  const [query, setQuery] = useState("");
  useEffect(() => setQuery(window.location.search), [pathname]);
  // Language switch: remembers the choice and opens this page in the other language.
  const switchHref = `/api/lang?to=${lang === "sw" ? "en" : "sw"}&path=${encodeURIComponent(pathname + query)}`;
  const router = useRouter();
  const navRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const shopBtnRef = useRef<HTMLButtonElement>(null);
  const megaId = useId();
  const searchId = useId();
  const [drawerDept, setDrawerDept] = useState<string | null>(null);

  const close = useCallback(() => setOpen("none"), []);
  const [me, setMe] = useState<{ signedIn: boolean; firstName: string | null; cartCount: number }>({ signedIn: false, firstName: null, cartCount: 0 });
  const [bump, setBump] = useState(0);

  // Cart count and sign-in state come from the commerce session (A1.1), fetched so pages stay static.
  useEffect(() => {
    if (!commerce) return;
    let alive = true;
    fetch("/api/session", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && d && setMe(d))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [commerce, pathname]);

  useEffect(() => {
    const onCart = (e: Event) => {
      const count = (e as CustomEvent<{ count?: number }>).detail?.count;
      if (typeof count === "number") {
        setMe((m) => ({ ...m, cartCount: count }));
        setBump((b) => b + 1);
      }
    };
    window.addEventListener("deed:cart", onCart);
    return () => window.removeEventListener("deed:cart", onCart);
  }, []);

  // Close on navigation.
  useEffect(() => {
    setOpen("none");
  }, [pathname]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && open !== "none") {
        if (open === "all") shopBtnRef.current?.focus();
        close();
        return;
      }
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setOpen("search");
        searchRef.current?.focus();
      }
    }
    function onPointer(e: PointerEvent) {
      if (open !== "none" && open !== "drawer") {
        if (navRef.current && !navRef.current.contains(e.target as Node)) close();
      }
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open, close]);

  useEffect(() => {
    document.documentElement.style.overflow = open === "drawer" ? "hidden" : "";
  }, [open]);

  const current = departments.find((d) => d.slug === active) ?? departments[0];
  const showTabBar = !pathname.startsWith("/renewed/") && !pathname.startsWith("/p/") && !pathname.startsWith("/checkout");

  const searchForm = (
    <form
      action="/search"
      role="search"
      onSubmit={(e) => {
        // Navigate first, then close: unmounting the form mid-submit would cancel the search.
        e.preventDefault();
        const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
        router.push(q ? `/search?q=${encodeURIComponent(q)}` : "/search");
        close();
      }}
    >
      <label className="search-field">
        {icons.search}
        <span className="visually-hidden">{t.searchStore}</span>
        <input
          ref={searchRef}
          type="search"
          name="q"
          placeholder={t.searchPlaceholder}
          onFocus={() => setOpen("search")}
          autoComplete="off"
          enterKeyHint="search"
        />
      </label>
    </form>
  );

  // Checkout keeps its own quiet header (A2.4): nothing to wander off to mid-payment.
  if (pathname.startsWith("/checkout")) {
    return (
      <div className="nav-wrap">
        <div className="container">
          <div className="nav nav-checkout">
            <Link href="/" className="nav-logo" aria-label={t.home}>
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
  }

  const bar = departments.filter((d) => d.inBar);
  const openDept = open.startsWith("d:") ? departments.find((d) => `d:${d.slug}` === open) : undefined;

  const deptLinks = (d: NavDepartment, onPick?: () => void) => (
    <div className="hdr-cols">
      {d.groups.map((g) => (
        <div key={g.name} className="hdr-grp">
          {g.links.length ? (
            <h3>{g.name}</h3>
          ) : (
            <Link href={g.href} className="hdr-grp-solo" onClick={onPick}>
              {g.name} <span>{g.count}</span>
            </Link>
          )}
          {g.links.map((c) => (
            <Link key={c.href} href={c.href} onClick={onPick}>
              {c.name} <span>{c.count}</span>
            </Link>
          ))}
          {g.links.length > 1 && d.groups.length > 1 ? (
            <Link href={g.href} className="hdr-see" onClick={onPick}>
              {t.seeAll.replace("{name}", g.name)}
            </Link>
          ) : null}
        </div>
      ))}
    </div>
  );

  return (
    <div className="nav-wrap hdr-wrap">
      <header ref={navRef} className="hdr">
        <div className="container hdr-r1">
          <button
            type="button"
            className="btn btn-icon nav-menu-btn"
            aria-label={t.openMenu}
            aria-expanded={open === "drawer"}
            onClick={() => setOpen("drawer")}
          >
            {icons.bars}
          </button>
          <Link href="/" className="nav-logo" aria-label={t.home}>
            {logo}
          </Link>

          <div className="hdr-search">
            {searchForm}
            {open === "search" ? (
              <div className="search-panel" id={searchId} role="dialog" aria-label={t.searchDialog}>
                <p className="eyebrow">{t.popular}</p>
                <div className="chips">
                  {popularSearches.map((s) => (
                    <Link key={s.href} href={s.href} className="chip" onClick={close}>
                      {s.label}
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <Link href={business.href} className="hdr-biz">
            {business.icon}
            {business.label}
          </Link>

          <div className="nav-actions hdr-acts">
            <a className="nav-lang" href={switchHref} hrefLang={lang === "sw" ? "en" : "sw"} rel="alternate">
              {t.switchLabel}
            </a>
            <button type="button" className="btn btn-icon hdr-search-btn" aria-label={t.searchButton} onClick={() => { setOpen("search"); searchRef.current?.focus(); }}>
              {icons.search}
            </button>
            {commerce ? (
              <>
                <Link className="hdr-act nav-account" href={me.signedIn ? "/account" : "/sign-in"} aria-label={me.signedIn ? `${t.yourAccount}${me.firstName ? `, ${me.firstName}` : ""}` : t.signIn}>
                  {icons.user}
                  <span className="hdr-act-label">{me.signedIn ? me.firstName ?? t.tabs.account : t.signIn}</span>
                </Link>
                <Link className="hdr-act nav-saved" href={me.signedIn ? "/account/saved" : "/sign-in?next=/account/saved"} aria-label={t.saved}>
                  {icons.heart}
                  <span className="hdr-act-label">{t.savedShort}</span>
                </Link>
                <Link className="hdr-act hdr-cart nav-cart" href="/cart" aria-label={me.cartCount === 1 ? t.cartOne : t.cartMany.replace("{n}", String(me.cartCount))}>
                  {icons.cart}
                  <span className="hdr-act-label">{t.tabs.cart}</span>
                  {me.cartCount ? (
                    <span key={bump} className="cart-count" aria-hidden="true">
                      {me.cartCount}
                    </span>
                  ) : null}
                </Link>
              </>
            ) : (
              <a className="btn btn-icon" href={whatsappHref} aria-label={t.whatsapp} rel="noopener">
                {icons.whatsapp}
              </a>
            )}
          </div>
        </div>

        <nav className="hdr-r2" aria-label={t.departments}>
          <div className="container hdr-bar">
            <button
              ref={shopBtnRef}
              type="button"
              className="hdr-dp hdr-all"
              aria-expanded={open === "all"}
              aria-controls={megaId}
              onClick={() => setOpen(open === "all" ? "none" : "all")}
            >
              {icons.bars} {t.allCategories}
            </button>
            <span className="hdr-sep" aria-hidden="true" />
            {bar.map((d) => (
              <button
                key={d.slug}
                type="button"
                className="hdr-dp"
                aria-expanded={open === `d:${d.slug}`}
                onClick={() => setOpen(open === `d:${d.slug}` ? "none" : `d:${d.slug}`)}
              >
                <span className="hdr-dp-ic">{d.icon}</span>
                {d.navLabel}
                <span className="hdr-cv">{icons.chevDown}</span>
              </button>
            ))}
            <div className="hdr-offers">
              {offers.length ? <span className="hdr-sep" aria-hidden="true" /> : null}
              {offers.map((l) => (
                <Link key={l.href} href={l.href} className="hdr-dp" aria-current={pathname === l.href ? "page" : undefined}>
                  <span className="hdr-off-ic">{l.icon}</span>
                  {l.label}
                  {l.badge ? <span className="badge badge-sale">{l.badge}</span> : null}
                </Link>
              ))}
            </div>
          </div>
        </nav>

        {open === "all" && current ? (
          <div className="container hdr-all-wrap">
            <div className="mega" id={megaId}>
              <ul className="mega-depts">
                {departments.map((d) => (
                  <li key={d.slug}>
                    <Link
                      href={d.href}
                      className="mega-dept"
                      aria-current={d.slug === current.slug ? "true" : undefined}
                      onPointerEnter={() => setActive(d.slug)}
                      onFocus={() => setActive(d.slug)}
                    >
                      <span className="dept-icon">{d.icon}</span>
                      {d.name}
                      <span className="chev">{icons.chevRight}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="mega-panel">
                <h2>{current.name}</h2>
                <p className="t-small t-muted">
                  {current.blurb}
                  {current.countLabel ? ` · ${current.countLabel}` : ""}
                </p>
                {current.groups.length ? deptLinks(current, close) : <div style={{ height: 18 }} />}
                <Link href={current.href} className="text-link">
                  {t.seeAll.replace("{name}", current.name.toLowerCase())} {icons.arrow}
                </Link>
              </div>
            </div>
          </div>
        ) : null}

        {openDept ? (
          <div className="hdr-panel" role="region" aria-label={openDept.name}>
            <div className="container hdr-panel-in">
              <div className="hdr-intro">
                <h2>{openDept.name}</h2>
                {openDept.blurb ? <p>{openDept.blurb}</p> : null}
                <Link href={openDept.href} className="text-link">
                  {t.seeAll.replace("{name}", openDept.name)} {icons.arrow}
                </Link>
              </div>
              {deptLinks(openDept, close)}
              {openDept.featured ? (
                <Link href={openDept.featured.href} className="mega-feature" style={{ textDecoration: "none" }} onClick={close}>
                  <span className="eyebrow">{openDept.featured.eyebrow}</span>
                  <p>{openDept.featured.title}</p>
                  <span className="text-link">
                    {openDept.featured.cta} {icons.arrow}
                  </span>
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}
      </header>
      {open === "all" || openDept ? <div className="hdr-dim" onClick={close} aria-hidden="true" /> : null}
      {showTabBar ? (
        <nav className="tabbar" aria-label={t.quickLinks}>
          <Link href="/" className="tab" aria-current={pathname === "/" ? "page" : undefined}>
            {icons.home}
            <span>{t.tabs.home}</span>
          </Link>
          <button type="button" className="tab" aria-expanded={open === "drawer"} onClick={() => setOpen("drawer")} data-active={pathname.startsWith("/c/") ? "" : undefined}>
            {icons.grid}
            <span>{t.tabs.shop}</span>
          </button>
          <button type="button" className="tab" aria-expanded={open === "search"} onClick={() => setOpen(open === "search" ? "none" : "search")} data-active={pathname === "/search" ? "" : undefined}>
            {icons.search}
            <span>{t.tabs.search}</span>
          </button>
          {commerce ? (
            <>
              <Link href="/cart" className="tab" aria-current={pathname === "/cart" ? "page" : undefined}>
                <span className="tab-icon">
                  {icons.cart}
                  {me.cartCount ? <span className="cart-count">{me.cartCount}</span> : null}
                </span>
                <span>{t.tabs.cart}</span>
              </Link>
              <Link href={me.signedIn ? "/account" : "/sign-in"} className="tab" aria-current={pathname.startsWith("/account") ? "page" : undefined}>
                {icons.user}
                <span>{t.tabs.account}</span>
              </Link>
            </>
          ) : (
            <>
              <Link href="/deals" className="tab" aria-current={pathname === "/deals" ? "page" : undefined}>
                {icons.tag}
                <span>{t.tabs.deals}</span>
              </Link>
              <Link href="/help" className="tab" aria-current={pathname.startsWith("/help") ? "page" : undefined}>
                {icons.help}
                <span>{t.tabs.help}</span>
              </Link>
            </>
          )}
        </nav>
      ) : null}

      {open === "drawer" ? (
        <>
          <div className="drawer-scrim" onClick={close} aria-hidden="true" />
          <div className="drawer" role="dialog" aria-modal="true" aria-label={t.menu}>
            <div className="drawer-head">
              <Link href="/" aria-label={t.home} onClick={close}>
                {logo}
              </Link>
              <button type="button" className="btn btn-icon" aria-label={t.closeMenu} onClick={close} autoFocus>
                {icons.close}
              </button>
            </div>
            {searchForm}
            {campaign ? (
              <Link href={campaign.href} className="btn btn-secondary btn-block" style={{ marginTop: 12, justifyContent: "space-between" }} onClick={close}>
                {campaign.label} {icons.arrow}
              </Link>
            ) : null}
            <p className="eyebrow">{t.shopByDept}</p>
            <ul className="drawer-list">
              {departments.map((d) => {
                const isOpen = drawerDept === d.slug;
                return (
                  <li key={d.slug} className="drawer-dept">
                    <button type="button" aria-expanded={isOpen} onClick={() => setDrawerDept(isOpen ? null : d.slug)}>
                      <span className="mega-dept" style={{ padding: 0, minHeight: 0, width: "auto" }} aria-current={isOpen ? "true" : undefined}>
                        <span className="dept-icon">{d.icon}</span>
                      </span>
                      {d.name}
                      <span className="chev hdr-cv">{icons.chevDown}</span>
                    </button>
                    {isOpen ? (
                      <div className="drawer-groups">
                        {deptLinks(d, close)}
                        <Link href={d.href} className="hdr-see" onClick={close}>
                          {t.seeAll.replace("{name}", d.name)} {icons.arrow}
                        </Link>
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <a className="btn btn-outline btn-block" href={switchHref} hrefLang={lang === "sw" ? "en" : "sw"} style={{ marginTop: 12 }}>
              {t.switchLabel}
            </a>
            <p className="eyebrow">{t.moreFromDeed}</p>
            <ul className="drawer-list">
              {links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} onClick={close}>
                    {l.label}
                    {l.badge ? <span className="badge badge-sale">{l.badge}</span> : null}
                    <span className="chev">{icons.chevRight}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : null}
    </div>
  );
}
