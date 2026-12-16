"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useSyncExternalStore } from "react";

/**
 * The header's only client code (§17 speed budget). The header itself is
 * server-rendered: the phone menu is a native popover, department panels are
 * <details> elements, and search suggestions open on focus. What needs the
 * browser lives here: who is signed in and the cart count, the active tab,
 * closing menus after navigating, Esc / click-outside for the panels, and "/".
 */

/** The page's address without the language prefix, whichever form the router reports. */
export function plainPath(p: string): string {
  const m = p.match(/^\/(en|sw)(\/.*)?$/);
  return m ? m[2] || "/" : p;
}

// ---- Who is signed in, and the cart count (fetched, so pages stay static) ----
// `known`: false until this browser has heard from /api/session once. Until then the header says "Account",
// never "Sign in" to someone who is signed in. The last answer is kept in this browser, so the name and cart
// count show at once on the next page while the session is checked again.
type Me = { known: boolean; signedIn: boolean; firstName: string | null; cartCount: number; bump: number; business: { firstName: string | null } | null };
const ME_KEY = "deed:me";
let me: Me = { known: false, signedIn: false, firstName: null, cartCount: 0, bump: 0, business: null };
const initial = me;
if (typeof window !== "undefined") {
  try {
    const saved = JSON.parse(localStorage.getItem(ME_KEY) ?? "null") as Partial<Me> | null;
    if (saved && typeof saved.signedIn === "boolean") me = { ...me, ...saved, known: true, bump: 0 };
  } catch {
    /* private mode or bad data: wait for the session check */
  }
}
const subs = new Set<() => void>();
const set = (next: Partial<Me>) => {
  me = { ...me, ...next };
  if ("signedIn" in next) me.known = true;
  try {
    localStorage.setItem(ME_KEY, JSON.stringify({ signedIn: me.signedIn, firstName: me.firstName, cartCount: me.cartCount, business: me.business }));
  } catch {
    /* storage full or blocked */
  }
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};
function useMe(): Me {
  return useSyncExternalStore(subscribe, () => me, () => initial);
}
if (typeof window !== "undefined") {
  window.addEventListener("deed:cart", (e) => {
    const count = (e as CustomEvent<{ count?: number }>).detail?.count;
    if (typeof count === "number") set({ cartCount: count, bump: me.bump + 1 });
  });
}

const closeDetails = () =>
  document.querySelectorAll<HTMLDetailsElement>(".hdr details[open]").forEach((d) => {
    d.open = false;
    d.classList.remove("is-closing", "is-switch", "by-hover");
  });

/** Effects only: refresh the session, close menus on navigation, Esc, click outside and "/". */
export function HeaderEffects({ commerce }: { commerce: boolean }) {
  const pathname = usePathname();
  // The header's real height (one row on a phone, two with the department bar on a computer, more with
  // a sale strip), kept in --hdr-h so whatever sticks below it (filters, gallery, cart summary) sits
  // under it instead of behind it.
  useEffect(() => {
    const wrap = document.querySelector<HTMLElement>(".nav-wrap");
    if (!wrap || typeof ResizeObserver === "undefined") return;
    const root = document.documentElement;
    // The observer reports the size it measured itself (first report on observe), so nothing here asks
    // the browser for layout while styles are still settling: that forced a reflow on every page load.
    let last = -1;
    const ro = new ResizeObserver(([entry]) => {
      const box = entry?.borderBoxSize?.[0];
      const h = Math.round(box ? box.blockSize : entry?.contentRect.height ?? 0);
      if (h === last) return;
      last = h;
      root.style.setProperty("--hdr-h", `${h}px`);
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (commerce)
      fetch("/api/session", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && set(d))
        .catch(() => {});
    closeDetails();
    document.querySelectorAll<HTMLElement>(".drawer").forEach((d) => {
      try {
        d.hidePopover();
      } catch {
        d.classList.remove("is-open");
      }
    });
    const a = document.activeElement as HTMLElement | null;
    if (a?.closest(".hdr-search")) a.blur();
  }, [pathname, commerce]);

  // Department menus on a mouse or trackpad: pointing opens the panel (after a short pause, so sweeping
  // across the bar doesn't flash panels), leaving it closes it softly after a moment's grace, and
  // clicking a link in it fades it out while the page changes. A department's own button then goes
  // to the department. Touch screens and keyboards keep tap / Enter to open.
  const router = useRouter();
  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const bar = document.querySelector<HTMLElement>(".hdr-r2");
    if (!bar) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const FADE = reduce ? 0 : 170;
    let openTimer: number | undefined;
    let closeTimer: number | undefined;
    const clear = () => {
      window.clearTimeout(openTimer);
      window.clearTimeout(closeTimer);
    };
    const softClose = (d: HTMLDetailsElement) => {
      if (!d.open || d.classList.contains("is-closing")) return;
      d.classList.add("is-closing");
      window.setTimeout(() => {
        d.open = false;
        d.classList.remove("is-closing", "is-switch", "by-hover");
      }, FADE);
    };
    const openOne = (d: HTMLDetailsElement) => {
      const current = bar.querySelector<HTMLDetailsElement>("details.hdr-dd[open]:not(.is-closing)");
      if (current === d) return;
      // Moving from one open panel to the next swaps it straight away, without replaying the entrance.
      d.classList.toggle("is-switch", Boolean(current));
      if (current) current.classList.remove("by-hover");
      d.classList.remove("is-closing");
      d.classList.add("by-hover");
      d.open = true;
    };
    const onOver = (e: PointerEvent) => {
      if (!fine.matches || e.pointerType !== "mouse") return;
      const d = (e.target as Element).closest<HTMLDetailsElement>("details.hdr-dd");
      if (!d) return;
      window.clearTimeout(closeTimer);
      if (d.open && !d.classList.contains("is-closing")) return;
      window.clearTimeout(openTimer);
      const anyOpen = bar.querySelector("details.hdr-dd[open]:not(.is-closing)");
      openTimer = window.setTimeout(() => openOne(d), anyOpen ? 0 : 110);
    };
    const onOut = (e: PointerEvent) => {
      if (!fine.matches || e.pointerType !== "mouse") return;
      const from = (e.target as Element).closest<HTMLDetailsElement>("details.hdr-dd");
      const to = (e.relatedTarget as Element | null)?.closest?.("details.hdr-dd");
      if (!from || to === from) return;
      window.clearTimeout(openTimer);
      if (to) return; // onOver of the next one takes over
      closeTimer = window.setTimeout(() => {
        const d = bar.querySelector<HTMLDetailsElement>("details.hdr-dd[open]");
        if (d && d.classList.contains("by-hover")) softClose(d);
      }, 220);
    };
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element;
      const d = target.closest<HTMLDetailsElement>("details.hdr-dd");
      if (!d) return;
      const summary = target.closest("summary");
      if (summary) {
        // Opened by pointing: the button itself is a link to its department.
        const href = summary.getAttribute("data-href");
        if (href && fine.matches && d.open && d.classList.contains("by-hover")) {
          e.preventDefault();
          clear();
          softClose(d);
          router.push(href);
        }
        return;
      }
      // A link in the panel: fade the panel out while the page loads.
      if (target.closest("a[href]")) {
        clear();
        softClose(d);
      }
    };
    bar.addEventListener("pointerover", onOver);
    bar.addEventListener("pointerout", onOut);
    bar.addEventListener("click", onClick);
    return () => {
      clear();
      bar.removeEventListener("pointerover", onOver);
      bar.removeEventListener("pointerout", onOut);
      bar.removeEventListener("click", onClick);
    };
  }, [router]);

  useEffect(() => {
    // Phones get the shorter search placeholder so it isn't cut off.
    if (window.matchMedia("(max-width: 900px)").matches)
      document.querySelectorAll<HTMLInputElement>("input[data-short]").forEach((i) => (i.placeholder = i.dataset.short ?? i.placeholder));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        const open = document.querySelector<HTMLDetailsElement>(".hdr details[open]");
        if (open) {
          open.open = false;
          open.querySelector("summary")?.focus();
        }
        return;
      }
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        document.getElementById("site-search")?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element | null)?.closest?.(".hdr details[open]")) closeDetails();
    };
    // Browsers without popovers (before 2023): the menu button toggles a class instead.
    const noPopover = !("popover" in HTMLElement.prototype);
    const onClick = (e: MouseEvent) => {
      const b = (e.target as Element | null)?.closest?.("[popovertarget]");
      const el = b && document.getElementById(b.getAttribute("popovertarget")!);
      if (el) el.classList.toggle("is-open", b.getAttribute("popovertargetaction") !== "hide");
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    if (noPopover) document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("click", onClick);
    };
  }, []);
  return null;
}

const inPortal = (path: string) => path === "/b" || path.startsWith("/b/");

/**
 * Where the account link goes and what it says. In the business portal, or when
 * only a Deed Business account is signed in, it is the business account.
 */
export function accountLink(m: Pick<Me, "signedIn" | "firstName" | "business">, path: string): { href: string; name: string | null; business: boolean } | null {
  if (m.business && (inPortal(path) || !m.signedIn)) return { href: "/b", name: m.business.firstName, business: true };
  if (m.signedIn) return { href: "/account", name: m.firstName, business: false };
  return null;
}

/** "For business": once a Deed Business user is signed in, it opens their portal instead. */
export function BusinessLink({ href, label, portalLabel, icon }: { href: string; label: string; portalLabel: string; icon: ReactNode }) {
  const m = useMe();
  const path = plainPath(usePathname());
  return (
    <Link href={m.business ? "/b" : href} className="hdr-biz" aria-current={inPortal(path) || path === href ? "page" : undefined}>
      {icon}
      {m.business ? portalLabel : label}
    </Link>
  );
}

/** Account, saved and cart in the top row. */
export function HeaderSession({ icons, t }: { icons: { user: ReactNode; heart: ReactNode; cart: ReactNode }; t: { account: string; yourAccount: string; signIn: string; saved: string; savedShort: string; cart: string; cartOne: string; cartMany: string } }) {
  const m = useMe();
  const acct = accountLink(m, plainPath(usePathname()));
  const label = acct ? acct.name ?? t.account : m.known ? t.signIn : t.account;
  return (
    <>
      <Link className="hdr-act nav-account" href={acct?.href ?? "/sign-in"} aria-label={acct ? `${acct.business ? "Deed Business account" : t.yourAccount}${acct.name ? `, ${acct.name}` : ""}` : t.signIn}>
        {icons.user}
        <span className="hdr-act-label">{label}</span>
      </Link>
      <Link className="hdr-act nav-saved" href="/account/saved" aria-label={t.saved}>
        {icons.heart}
        <span className="hdr-act-label">{t.savedShort}</span>
      </Link>
      <Link className="hdr-act hdr-cart nav-cart" href="/cart" aria-label={m.cartCount === 1 ? t.cartOne : t.cartMany.replace("{n}", String(m.cartCount))}>
        {icons.cart}
        <span className="hdr-act-label">{t.cart}</span>
        {m.cartCount ? (
          <span key={m.bump} className="cart-count" aria-hidden="true">
            {m.cartCount}
          </span>
        ) : null}
      </Link>
    </>
  );
}

/** The phone tab bar (§14.3). Hidden where the buy bar, checkout, sign-in or the assistant's composer takes its place. */
export function TabBar({ commerce, icons, t }: { commerce: boolean; icons: { home: ReactNode; grid: ReactNode; search: ReactNode; cart: ReactNode; user: ReactNode; tag: ReactNode; help: ReactNode }; t: { label: string; home: string; shop: string; search: string; cart: string; account: string; deals: string; help: string } }) {
  const path = plainPath(usePathname());
  const m = useMe();
  if (path.startsWith("/renewed/") || path.startsWith("/p/") || path.startsWith("/checkout") || path.startsWith("/sign-in") || path === "/ai") return null;
  const cur = (on: boolean) => (on ? ("page" as const) : undefined);
  return (
    <nav className="tabbar" aria-label={t.label}>
      <Link href="/" className="tab" aria-current={cur(path === "/")} prefetch={false}>
        {icons.home}
        <span>{t.home}</span>
      </Link>
      <button type="button" className="tab tab-shop" popoverTarget="site-drawer" data-active={path.startsWith("/c/") ? "" : undefined}>
        {icons.grid}
        <span>{t.shop}</span>
      </button>
      <label htmlFor="site-search" className="tab" data-active={path === "/search" ? "" : undefined}>
        {icons.search}
        <span>{t.search}</span>
      </label>
      {commerce ? (
        <>
          <Link href="/cart" className="tab" aria-current={cur(path === "/cart")}>
            <span className="tab-icon">
              {icons.cart}
              {m.cartCount ? <span className="cart-count">{m.cartCount}</span> : null}
            </span>
            <span>{t.cart}</span>
          </Link>
          <Link href={accountLink(m, path)?.href ?? "/sign-in"} className="tab" aria-current={cur(path.startsWith("/account") || inPortal(path))}>
            {icons.user}
            <span>{t.account}</span>
          </Link>
        </>
      ) : (
        <>
          <Link href="/deals" className="tab" aria-current={cur(path === "/deals")}>
            {icons.tag}
            <span>{t.deals}</span>
          </Link>
          <Link href="/help" className="tab" aria-current={cur(path.startsWith("/help"))}>
            {icons.help}
            <span>{t.help}</span>
          </Link>
        </>
      )}
    </nav>
  );
}

/** A header link that knows when it is the current page. */
export function NavLink({ href, className, children }: { href: string; className: string; children: ReactNode }) {
  const path = plainPath(usePathname());
  return (
    <Link href={href} className={className} aria-current={path === href ? "page" : undefined}>
      {children}
    </Link>
  );
}

/** Checkout keeps its own quiet header (A2.4): nothing to wander off to mid-payment. */
export function CheckoutGate({ checkout, children }: { checkout: ReactNode; children: ReactNode }) {
  return plainPath(usePathname()).startsWith("/checkout") ? checkout : children;
}
