import { getImageProps } from "@/lib/image";
import Link from "@/components/StoreLink";

import { activeCampaign, campaignIn, currentPrice, liveCampaign, productHref, isRealBrand, studentLaptopsHref } from "@/lib/catalog";
import { departmentExtras, kShort } from "@/lib/menu-extras";
import { formatKes } from "@/lib/format";
import { cardSwitchedOn } from "@/lib/erp/commerce";
import { getLiveCampaigns, getMenu, getProducts, isMockMode, type StoreCampaign } from "@/lib/erp/client";
import { smsConfigured } from "@/lib/sms";
import type { Menu, Product } from "@/lib/erp/types";
import { formatTimeLeft } from "@/lib/format";
import { dict, type Lang } from "@/lib/i18n";
import { CURRENT_PHASE, NAV_LINKS, site, whatsappLink } from "@/lib/site";

import { SERVICE_PAGES } from "@/lib/services";

import { HeaderNav, type NavDepartment } from "./HeaderNav";
import { Icon } from "./Icon";
import { ProductImage } from "./ProductImage";
import { SubscribeForm } from "./SubscribeForm";

const POPULAR_SEARCHES = [
  { key: "students", href: studentLaptopsHref },
  { key: "thinkpad", href: "/search?q=thinkpad" },
  { key: "i7", href: "/search?q=core+i7" },
  { key: "gb16", href: "/search?q=16gb" },
  { key: "inkTank", href: "/search?q=ink+tank" },
  { key: "wifi6", href: "/search?q=wi-fi+6+router" },
] as const;

const NAV_KEY: Record<string, keyof ReturnType<typeof dict>["chrome"]["nav"]> = { "/deals": "deals", "/lipa-pole-pole": "lpp", "/trade-in": "tradeIn", "/services": "services", "/business": "business", "/help": "help" };

import { departmentHref } from "@/lib/nav";

export { departmentHref };

/**
 * A static brand image as a plain <img> (next/image's client code isn't needed for it). Served as the file
 * itself: the logos are small, and through the image optimiser the header first painted without one while
 * it was busy (and the footer asked for a 3,840 px copy of a 70 px logo).
 */
function BrandImage(p: { src: string; alt: string; width: number; height: number; sizes: string; priority?: boolean }) {
  const { props } = getImageProps({ ...p, unoptimized: true });
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...props} alt={p.alt} />;
}

/** Loads what the header needs. If the ERP can't be reached, the header still renders without the menu. */
async function loadChrome(): Promise<{ menu: Menu; products: Product[]; campaigns: StoreCampaign[] }> {
  try {
    const [menu, products, campaigns] = await Promise.all([getMenu(), getProducts(), getLiveCampaigns()]);
    return { menu, products, campaigns };
  } catch (err) {
    console.error("[chrome] could not load menu", err);
    return { menu: { departments: [] }, products: [], campaigns: [] };
  }
}

/** Same test as the Deals page: a live campaign with at least one product in it. */
function hasDeals(products: Product[]): boolean {
  const now = Date.now();
  return Boolean(liveCampaign(products, now)) && products.some((p) => activeCampaign(p, now));
}

/** Types of item a menu heading lists before "See all". */
const MENU_KINDS = 9;

export async function SiteHeader({ lang }: { lang: Lang }) {
  const t = dict(lang).chrome;
  const { menu, products, campaigns } = await loadChrome();
  const campaign = campaignIn(products, campaigns, "top_bar");

  const now = Date.now();
  const departments: NavDepartment[] = menu.departments.map((d) => {
    const extras = d.kind === "services" ? undefined : departmentExtras(d, products, now);
    const pick = extras?.topPick;
    // What a heading leads to: its categories when it has several, else the types of item in its one category.
    const withStock = extras?.groups.filter((g) => g.count > 0) ?? [];
    const lone = withStock.length === 1 && withStock[0]!.kinds.length ? withStock[0]! : undefined;
    const several = (gi: number) => (d.groups[gi]?.categories.filter((c) => (extras?.categoryCounts[c.slug] ?? 0) > 0).length ?? 0) > 1;
    const typed = extras?.groups.flatMap((g, gi) => (several(gi) ? g.kinds.slice(0, 6) : [])) ?? [];
    return {
      slug: d.slug,
      name: d.name,
      href: departmentHref(d.slug, d.kind),
      blurb: d.blurb,
      // What can be bought now (in stock or ordered in), not the ERP's count with sold-out units in it.
      count: extras?.count ?? d.count,
      countLabel: d.kind === "services" ? t.requestQuote : (extras?.count ?? d.count) ? t.inStockCount(extras?.count ?? d.count) : "",
      icon: <Icon name={d.icon} />,
      categories:
        d.kind === "services"
          ? []
          : d.categories.map((c) => ({ href: `/c/${d.slug}?category=${c.slug}`, name: c.name, count: extras?.categoryCounts[c.slug] ?? 0 })),
      featured: d.featured,
      navLabel: d.navLabel,
      inBar: d.inBar,
      groups: d.groups.map((g, gi) => {
        const href = (slug: string) => (d.kind === "services" ? "/services" : `/c/${d.slug}?category=${slug}`);
        const first = g.categories[0];
        const extra = extras?.groups[gi];
        // A heading alone links to its own category when the catalogue has it, else to its one link, else the department.
        const own = !g.categories.length && extra?.categorySlugs[0] && products.some((p) => p.departmentSlug === d.slug && p.categorySlug === extra.categorySlugs[0]);
        return {
          name: g.name,
          count: extra?.count ?? g.count,
          href: own ? href(extra!.categorySlugs[0]!) : g.categories.length === 1 && first ? href(first.slug) : departmentHref(d.slug, d.kind),
          links: extra?.kinds.length && !several(gi) ? extra.kinds.slice(0, MENU_KINDS).map((k) => ({ href: k.href, name: k.name, count: k.count })) : g.categories.map((c) => ({ href: href(c.slug), name: c.name, count: extras ? (extras.categoryCounts[c.slug] ?? 0) : c.count })),
          thumb: extra?.photo ? <ProductImage product={extra.photo} sizes="56px" /> : undefined,
          meta: [(extra?.count ?? g.count) ? t.inStockCount(extra?.count ?? g.count) : "", extra?.fromPrice ? t.fromPrice(formatKes(extra.fromPrice)) : ""].filter(Boolean).join(" · "),
        };
      }),
      tiles:
        lone && !several(extras!.groups.indexOf(lone))
          ? lone.kinds.slice(0, MENU_KINDS).map((k) => ({
              name: k.name,
              count: k.count,
              href: k.href,
              links: [],
              thumb: k.photo ? <ProductImage product={k.photo} sizes="56px" /> : undefined,
              meta: [t.inStockCount(k.count), k.fromPrice ? t.fromPrice(formatKes(k.fromPrice)) : ""].filter(Boolean).join(" · "),
            }))
          : undefined,
      shortcuts: extras
        ? [
            ...(typed.length ? [{ title: t.byType, links: typed.map((k) => ({ label: k.name, href: k.href })) }] : []),
            ...(d.slug === "laptops"
              ? [{ title: t.byNeed, links: [{ label: t.needStudents, href: studentLaptopsHref }, { label: t.needBusiness, href: "/search?q=thinkpad+elitebook+latitude+probook" }, { label: t.needPerformance, href: "/search?q=core+i7" }] }]
              : []),
            {
              title: t.byBudget,
              links: extras.budgets.map((b) => ({
                href: b.href,
                label: b.min && b.max ? t.budgetBetween(kShort(b.min), kShort(b.max)) : b.max ? t.budgetUnder(kShort(b.max)) : t.budgetOver(kShort(b.min ?? 0)),
              })),
            },
          ]
        : [],
      brands: (extras?.brands ?? []).map((b) => ({ name: b.name, count: b.count, logo: b.logo, href: `/c/${d.slug}?brand=${encodeURIComponent(b.name)}` })),
      topPick: pick
        ? {
            href: productHref(pick),
            name: pick.name.split(" — ")[0]!,
            brand: isRealBrand(pick.brand) ? pick.brand : "",
            price: formatKes(currentPrice(pick, now)),
            was: activeCampaign(pick, now) ? formatKes(pick.price) : undefined,
            label: (pick.soldLast7Days ?? 0) > 0 ? t.sellingFast : t.topPick,
            thumb: <ProductImage product={pick} sizes="200px" />,
          }
        : undefined,
    };
  });

  // "Up to 3% off" sells nothing: under 10% the top bar leads with the shilling saving, as the home banner does.
  const smallSale = !!campaign && campaign.maxPct < 10 && (campaign.maxSave ?? 0) > 0;
  // Deals only shows while something is on sale, so the menu never leads to an empty page.
  const dealsOn = hasDeals(products);
  const links = NAV_LINKS.filter((l) => l.phase <= CURRENT_PHASE && (l.href !== "/deals" || dealsOn)).map((l) => ({
    href: l.href,
    label: NAV_KEY[l.href] ? t.nav[NAV_KEY[l.href]!] : l.label,
    badge: "badge" in l && campaign ? t.nav.sale : undefined,
  }));
  // Row 2, right: the offers. IT services is under All categories; Help is in the footer and the phone menu.
  const OFFER_ICONS: Record<string, string> = { "/deals": "tag", "/lipa-pole-pole": "piggy-bank", "/trade-in": "arrow-right-arrow-left" };
  const offers = links.filter((l) => l.href in OFFER_ICONS).map((l) => ({ ...l, icon: <Icon name={OFFER_ICONS[l.href] ?? "tag"} /> }));

  return (
    <>
      {isMockMode() ? (
        <div className="sample-bar" role="note">
          {t.sampleBar}
        </div>
      ) : process.env.SITE_ENV !== "production" ? (
        // Connected to an ERP but not the live site: M-Pesa prompts still reach real phones.
        <div className="sample-bar" role="note">
          {t.testBar}
          {smsConfigured() ? null : ` ${t.testBarNoSms}`}
        </div>
      ) : null}
      {campaign ? (
        <div className="campaign-bar">
          <div className="container">
            <span className="tag">{campaign.name}</span>
            <span>{smallSale ? t.campaignSave(formatKes(campaign.maxSave!), campaign.brands.slice(0, 2).join(" & ")) : t.campaignOff(campaign.maxPct, campaign.brands.slice(0, 2).join(" & "))}</span>
            <span className="ends">
              {t.endsIn} <span data-ends-at={campaign.endsAt} data-lang={lang}>
                {formatTimeLeft(campaign.endsAt, undefined, lang)}
              </span>
            </span>
            <Link href="/deals" prefetch={false}>
              {t.shopSale}
            </Link>
          </div>
        </div>
      ) : null}
      <HeaderNav
        logo={<BrandImage src="/brand/deed-logo-color-120.webp" alt="Deed Technologies" width={120} height={84} priority sizes="(max-width: 900px) 44px, 56px" />}
        departments={departments}
        links={links}
        offers={offers}
        business={{ href: "/business", label: dict(lang).chrome.footer.business, icon: <Icon name="building" /> }}
        popularSearches={POPULAR_SEARCHES.map((p) => ({ label: t.popularItems[p.key], href: p.href }))}
        campaign={campaign ? { label: `${campaign.name} · ${smallSale ? t.saveUpTo(formatKes(campaign.maxSave!)) : t.upToOff(campaign.maxPct)}`, href: "/deals" } : undefined}
        whatsappHref={whatsappLink(site.whatsappGreeting || "Hello Deed, I have a question.")}
        icons={{
          search: <Icon name="magnifying-glass" />,
          bars: <Icon name="bars" />,
          close: <Icon name="xmark" />,
          chevDown: <Icon name="chevron-down" />,
          chevRight: <Icon name="chevron-right" />,
          arrow: <Icon name="arrow-right" />,
          whatsapp: <Icon name="whatsapp" />,
          home: <Icon name="house" />,
          grid: <Icon name="table-cells-large" />,
          tag: <Icon name="tag" />,
          help: <Icon name="comment" />,
          cart: <Icon name="cart-shopping" />,
          user: <Icon name="user" />,
          heart: <Icon name="heart" />,
          bell: <Icon name="bell" />,
          shield: <Icon name="shield-halved" />,
          check: <Icon name="check" />,
          sliders: <Icon name="sliders" />,
        }}
        commerce={CURRENT_PHASE >= 2}
        lang={lang}
        t={{
          searchStore: t.searchStore,
          searchPlaceholder: t.searchPlaceholder,
          searchPlaceholderShort: t.searchPlaceholderShort,
          home: t.home,
          openMenu: t.openMenu,
          closeMenu: t.closeMenu,
          searchButton: t.searchButton,
          saved: t.saved,
          yourAccount: t.yourAccount,
          updates: t.updates,
          updatesNew: t.updatesNew,
          signIn: t.signIn,
          businessPortal: t.businessPortal,
          cartOne: t.cartOne,
          cartMany: t.cartMany,
          whatsapp: t.whatsapp,
          popular: t.popular,
          recent: t.recentSearches,
          clearRecent: t.clearRecent,
          quickLinks: t.quickLinks,
          tabs: t.tabs,
          shopByDept: t.shopByDept,
          moreFromDeed: t.moreFromDeed,
          shop: t.shop,
          seeAll: t.seeAll,
          checkout: t.checkout,
          secure: t.secure,
          menu: t.menu,
          main: t.main,
          searchDialog: t.searchDialog,
          allCategories: t.allCategories,
          shopByBrand: t.shopByBrand,
          viewProduct: t.viewProduct,
          departments: t.departmentsNav,
          savedShort: t.savedShort,
          switchLabel: dict(lang).lang.switchLabel,
        }}
      />
    </>
  );
}

/** A1.1 footer, option B: a trust band on white, then the navy footer with the email sign-up across the top. */
export async function SiteFooter({ lang }: { lang: Lang }) {
  const t = dict(lang).chrome.footer;
  const other = lang === "sw" ? "en" : "sw";
  const { menu, products } = await loadChrome();
  const dealsOn = hasDeals(products);
  const productDepts = menu.departments.filter((d) => d.kind === "products");
  const year = new Date().getFullYear();
  const TRUST_ICONS = ["screwdriver-wrench", "shield-halved", "store", "rotate-left"];
  return (
    <>
      <section className="footer-trust container" aria-label={t.whyLabel}>
        <ul>
          {t.trust.map(([title, text], i) => (
            <li key={title}>
              <span className="footer-trust-icon">
                <Icon name={TRUST_ICONS[i] ?? "check"} />
              </span>
              <span>
                <strong>{title}</strong>
                {text}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <footer className="site-footer">
        <a href="#top" className="to-top" aria-label={t.toTop}>
          <Icon name="chevron-down" />
        </a>
        <div className="container">
          <div className="footer-signup">
            <div>
              <p className="footer-signup-title">{t.subscribe.title}</p>
              <p className="footer-signup-note">{t.subscribe.note}</p>
            </div>
            <SubscribeForm lang={lang} text={t.subscribe} privacy={lang === "sw" ? "Jinsi tunavyotumia barua pepe yako" : "How we use your email"} />
          </div>
          <div className="footer-grid">
            <div className="footer-brand">
              <BrandImage src="/brand/deed-logo-white-210.webp" alt="Deed Technologies" width={210} height={147} sizes="70px" />
              <p>{t.blurb}</p>
              <div className="footer-contact">
                {/* Two links: tapping "Call" dials on a phone; WhatsApp opens a chat. One link for both left callers stuck in WhatsApp. */}
                <a className="footer-link" href={`tel:+${site.phoneCall}`}>
                  <Icon name="phone" /> {t.call} {site.phoneDisplay}
                </a>
                <a className="footer-link" href={whatsappLink(site.whatsappGreeting || "Hello Deed")}>
                  <Icon name="whatsapp" /> {t.whatsapp}
                </a>
                <a className="footer-link" href={`mailto:${site.email}`}>
                  <Icon name="envelope" /> {site.email}
                </a>
                {site.supportHours ? <span className="footer-hours">{site.supportHours}</span> : null}
              </div>
              {site.social.length ? (
                <div className="footer-elsewhere">
                  <span className="footer-elsewhere-label">{t.followUs}</span>
                  <div className="footer-elsewhere-links">
                    {site.social.map((s) => {
                      const name = `${s.label}${s.handle ? ` @${s.handle}` : ""}`;
                      return (
                        <a key={s.network} className="footer-elsewhere-link" href={s.url} rel="noopener" aria-label={name} title={name}>
                          <Icon name={s.network} />
                        </a>
                      );
                    })}
                  </div>
                </div>
              ) : null}
              {CURRENT_PHASE >= 2 ? (
                <p className="footer-pay">
                  <span>{t.payWith}</span>
                  <span className="footer-pay-chip">
                    <Icon name="mobile-screen-button" /> M-Pesa
                  </span>
                  {/* Card only once a card provider is set up; until then checkout shows it as "Coming soon". */}
                  {cardSwitchedOn() ? (
                    <span className="footer-pay-chip">
                      <Icon name="credit-card" /> {t.card}
                    </span>
                  ) : null}
                </p>
              ) : null}
            </div>
            <nav aria-label={t.shop}>
              <p className="footer-title">{t.shop}</p>
              <ul>
                {productDepts.map((d) => (
                  <li key={d.slug}>
                    <Link href={`/c/${d.slug}`} className="footer-dept">
                      <Icon name={d.icon} />
                      {d.name}
                    </Link>
                  </li>
                ))}
                {dealsOn ? (
                  <li>
                    <Link href="/deals" className="footer-dept">
                      <Icon name="tag" />
                      {t.deals}
                    </Link>
                  </li>
                ) : null}
              </ul>
            </nav>
            <nav aria-label={t.help}>
              <p className="footer-title">{t.help}</p>
              <ul>
                <li>
                  <Link href="/help">{t.helpCentre}</Link>
                </li>
                <li>
                  <Link href="/ai">{t.askDeed}</Link>
                </li>
                <li>
                  <Link href="/help#contact">{t.contact}</Link>
                </li>
                <li>
                  <Link href="/help#collection">{t.delivery}</Link>
                </li>
                <li>
                  {/* The public check by serial: cover and dates only. The certificate stays in the buyer's account. */}
                  <Link href="/warranty">{t.warrantyCheck}</Link>
                </li>
                <li>
                  <Link href="/help#returns">{t.returns}</Link>
                </li>
                <li>
                  <Link href="/help/grades">{t.gradeGuide}</Link>
                </li>
              </ul>
            </nav>
            <nav aria-label={t.deed}>
              <p className="footer-title">{t.deed}</p>
              <ul>
                <li>
                  <Link href="/repairs">{t.repairs}</Link>
                </li>
                <li>
                  <Link href="/parts">{t.parts}</Link>
                </li>
                <li>
                  <Link href="/services">{t.services}</Link>
                </li>
                <li>
                  <Link href="/xpress">{t.points}</Link>
                </li>
                <li>
                  <Link href="/xpress/apply">{t.agent}</Link>
                </li>
                <li>
                  <Link href="/business">{t.business}</Link>
                </li>
                <li>
                  <Link href="/guides">{t.guides}</Link>
                </li>
                <li>
                  <Link href="/terms">{t.terms}</Link>
                </li>
                <li>
                  <Link href="/privacy">{t.privacy}</Link>
                </li>
              </ul>
            </nav>
          </div>
          {/* English pages only for now (lib/landing.ts). */}
          {lang === "en" ? (
            <nav className="footer-popular" aria-label="Popular pages">
              <span>Popular:</span>
              <Link href="/renewed">Refurbished laptops</Link>
              <Link href="/laptops-under-30000">Laptops under 30,000</Link>
              <Link href="/student-laptops">Student laptops</Link>
              <Link href="/bulk-laptops">Bulk laptops for schools and offices</Link>
              <Link href="/computer-shop-nairobi">Computer shop in Nairobi</Link>
            </nav>
          ) : null}
          {lang === "en" ? (
            <nav className="footer-popular footer-services" aria-label="IT services">
              <span>Services:</span>
              {SERVICE_PAGES.map((s) => (
                <Link key={s.slug} href={`/services/${s.slug}`}>
                  {s.name}
                </Link>
              ))}
            </nav>
          ) : null}
          <div className="footer-legal">
            <span>
              © {year} Deed Technologies Ltd · {t.legal}
            </span>
            <span className="footer-legal-links">
              <span>
                {t.language}:{" "}
                <a href={`/api/lang?to=${other}`} hrefLang={other}>
                  {dict(lang).lang.switchLabel}
                </a>
              </span>
            </span>
          </div>
        </div>
      </footer>
    </>
  );
}
