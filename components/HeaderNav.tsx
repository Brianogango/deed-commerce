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
}

interface Props {
  logo: ReactNode;
  departments: NavDepartment[];
  links: { href: string; label: string; badge?: string }[];
  popularSearches: { label: string; href: string }[];
  campaign?: { label: string; href: string };
  icons: Record<"search" | "bars" | "close" | "chevDown" | "chevRight" | "arrow" | "whatsapp" | "home" | "grid" | "tag" | "help" | "cart" | "user" | "shield" | "heart", ReactNode>;
  /** Phase 2 onwards: cart and account in the nav and tab bar. */
  commerce: boolean;
  whatsappHref: string;
}

type Open = "none" | "shop" | "search" | "drawer";

/**
 * Floating nav (§14.3, A1.1): Shop opens the departments from the ERP's Shop
 * menu; pointing at one shows its categories, counts and a featured offer.
 * Search opens with the icon or "/". On phones a drawer holds search,
 * departments and the same links, and a floating tab bar sits under the thumb
 * (§14.3). Esc closes whatever is open.
 *
 * The tab bar hides on product pages, where the buy bar takes its place (A1.3).
 * From Phase 2 the tab bar reads Home · Shop · Search · Cart · Account.
 */
export function HeaderNav({ logo, departments, links, popularSearches, campaign, icons, whatsappHref, commerce }: Props) {
  const [open, setOpen] = useState<Open>("none");
  const [active, setActive] = useState(departments[0]?.slug ?? "");
  const pathname = usePathname();
  const router = useRouter();
  const navRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const shopBtnRef = useRef<HTMLButtonElement>(null);
  const megaId = useId();
  const searchId = useId();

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
        if (open === "shop") shopBtnRef.current?.focus();
        close();
        return;
      }
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setOpen("search");
      }
    }
    function onPointer(e: PointerEvent) {
      if (open === "shop" || open === "search") {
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
    if (open === "search") searchRef.current?.focus();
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
        <span className="visually-hidden">Search the store</span>
        <input
          ref={open === "search" ? searchRef : undefined}
          type="search"
          name="q"
          placeholder="Search laptops, printers, CCTV…"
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
            <Link href="/" className="nav-logo" aria-label="Deed Technologies, home">
              {logo}
            </Link>
            <span className="eyebrow" style={{ color: "var(--muted)" }}>
              Checkout
            </span>
            <span className="nav-secure">
              {icons.shield} Secure · M-Pesa verified with Safaricom
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="nav-wrap">
      <div className="container">
        <nav ref={navRef} className="nav" aria-label="Main">
          <button
            type="button"
            className="btn btn-icon nav-menu-btn"
            aria-label="Open menu"
            aria-expanded={open === "drawer"}
            onClick={() => setOpen("drawer")}
          >
            {icons.bars}
          </button>
          <Link href="/" className="nav-logo" aria-label="Deed Technologies, home">
            {logo}
          </Link>

          <ul className="nav-links">
            <li>
              <button
                ref={shopBtnRef}
                type="button"
                className="nav-link"
                aria-expanded={open === "shop"}
                aria-controls={megaId}
                onClick={() => setOpen(open === "shop" ? "none" : "shop")}
              >
                Shop {icons.chevDown}
              </button>
            </li>
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="nav-link" aria-current={pathname === l.href ? "page" : undefined}>
                  {l.label}
                  {l.badge ? <span className="badge badge-sale">{l.badge}</span> : null}
                </Link>
              </li>
            ))}
          </ul>

          <div className="nav-actions">
            <button
              type="button"
              className="btn btn-icon"
              aria-label="Search (press /)"
              aria-expanded={open === "search"}
              aria-controls={searchId}
              onClick={() => setOpen(open === "search" ? "none" : "search")}
            >
              {icons.search}
            </button>
            {commerce ? (
              <>
                <Link className="btn btn-icon nav-saved" href={me.signedIn ? "/account/saved" : "/sign-in?next=/account/saved"} aria-label="Saved items and price alerts">
                  {icons.heart}
                </Link>
                <Link className="btn btn-icon nav-account" href={me.signedIn ? "/account" : "/sign-in"} aria-label={me.signedIn ? `Your account${me.firstName ? `, ${me.firstName}` : ""}` : "Sign in"}>
                  {icons.user}
                  {me.firstName ? <span className="nav-name">{me.firstName}</span> : null}
                </Link>
                <Link className="btn btn-icon nav-cart" href="/cart" aria-label={`Cart, ${me.cartCount} ${me.cartCount === 1 ? "item" : "items"}`}>
                  {icons.cart}
                  {me.cartCount ? (
                    <span key={bump} className="cart-count" aria-hidden="true">
                      {me.cartCount}
                    </span>
                  ) : null}
                </Link>
              </>
            ) : (
              <a className="btn btn-icon" href={whatsappHref} aria-label="Chat with us on WhatsApp" rel="noopener">
                {icons.whatsapp}
              </a>
            )}
          </div>

          {open === "shop" && current ? (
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
                {current.categories.length ? (
                  <ul className="mega-cats">
                    {current.categories.map((c) => (
                      <li key={c.href}>
                        <Link href={c.href}>
                          {c.name} <span>{c.count}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div style={{ height: 18 }} />
                )}
                <Link href={current.href} className="text-link">
                  See all {current.name.toLowerCase()} {icons.arrow}
                </Link>
              </div>
              {current.featured ? (
                <Link href={current.featured.href} className="mega-feature" style={{ textDecoration: "none" }}>
                  <span className="eyebrow">{current.featured.eyebrow}</span>
                  <p>{current.featured.title}</p>
                  <span className="text-link">
                    {current.featured.cta} {icons.arrow}
                  </span>
                </Link>
              ) : (
                <div />
              )}
            </div>
          ) : null}

          {open === "search" ? (
            <div className="search-panel" id={searchId} role="dialog" aria-label="Search">
              {searchForm}
              <p className="eyebrow">Popular searches</p>
              <div className="chips">
                {popularSearches.map((s) => (
                  <Link key={s.href} href={s.href} className="chip" onClick={close}>
                    {s.label}
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </nav>
      </div>

      {showTabBar ? (
        <nav className="tabbar" aria-label="Quick links">
          <Link href="/" className="tab" aria-current={pathname === "/" ? "page" : undefined}>
            {icons.home}
            <span>Home</span>
          </Link>
          <button type="button" className="tab" aria-expanded={open === "drawer"} onClick={() => setOpen("drawer")} data-active={pathname.startsWith("/c/") ? "" : undefined}>
            {icons.grid}
            <span>Shop</span>
          </button>
          <button type="button" className="tab" aria-expanded={open === "search"} onClick={() => setOpen(open === "search" ? "none" : "search")} data-active={pathname === "/search" ? "" : undefined}>
            {icons.search}
            <span>Search</span>
          </button>
          {commerce ? (
            <>
              <Link href="/cart" className="tab" aria-current={pathname === "/cart" ? "page" : undefined}>
                <span className="tab-icon">
                  {icons.cart}
                  {me.cartCount ? <span className="cart-count">{me.cartCount}</span> : null}
                </span>
                <span>Cart</span>
              </Link>
              <Link href={me.signedIn ? "/account" : "/sign-in"} className="tab" aria-current={pathname.startsWith("/account") ? "page" : undefined}>
                {icons.user}
                <span>Account</span>
              </Link>
            </>
          ) : (
            <>
              <Link href="/deals" className="tab" aria-current={pathname === "/deals" ? "page" : undefined}>
                {icons.tag}
                <span>Deals</span>
              </Link>
              <Link href="/help" className="tab" aria-current={pathname.startsWith("/help") ? "page" : undefined}>
                {icons.help}
                <span>Help</span>
              </Link>
            </>
          )}
        </nav>
      ) : null}

      {open === "drawer" ? (
        <>
          <div className="drawer-scrim" onClick={close} aria-hidden="true" />
          <div className="drawer" role="dialog" aria-modal="true" aria-label="Menu">
            <div className="drawer-head">
              <Link href="/" aria-label="Deed Technologies, home" onClick={close}>
                {logo}
              </Link>
              <button type="button" className="btn btn-icon" aria-label="Close menu" onClick={close} autoFocus>
                {icons.close}
              </button>
            </div>
            {searchForm}
            {campaign ? (
              <Link href={campaign.href} className="btn btn-secondary btn-block" style={{ marginTop: 12, justifyContent: "space-between" }} onClick={close}>
                {campaign.label} {icons.arrow}
              </Link>
            ) : null}
            <p className="eyebrow">Shop by department</p>
            <ul className="drawer-list">
              {departments.map((d) => (
                <li key={d.slug}>
                  <Link href={d.href} onClick={close}>
                    <span className="mega-dept" style={{ padding: 0, minHeight: 0, width: "auto" }}>
                      <span className="dept-icon">{d.icon}</span>
                    </span>
                    {d.name}
                    <span className="chev">{icons.chevRight}</span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="eyebrow">More from Deed</p>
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
