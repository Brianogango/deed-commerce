import Image from "next/image";
import Link from "next/link";

import { liveCampaign } from "@/lib/catalog";
import { getMenu, getProducts, isMockMode } from "@/lib/erp/client";
import type { Menu, Product } from "@/lib/erp/types";
import { formatTimeLeft } from "@/lib/format";
import { CURRENT_PHASE, NAV_LINKS, site, whatsappLink } from "@/lib/site";

import { HeaderNav, type NavDepartment } from "./HeaderNav";
import { Icon } from "./Icon";

const POPULAR_SEARCHES = [
  { label: "For students", href: "/search?q=laptop+under+30k" },
  { label: "ThinkPad", href: "/search?q=thinkpad" },
  { label: "Core i7", href: "/search?q=core+i7" },
  { label: "16 GB", href: "/search?q=16gb" },
  { label: "Ink tank printer", href: "/search?q=ink+tank" },
  { label: "Wi-Fi 6 router", href: "/search?q=wi-fi+6" },
];

export function departmentHref(slug: string, kind: "products" | "services"): string {
  return kind === "services" ? "/services" : `/c/${slug}`;
}

/** Loads what the header needs. If the ERP can't be reached, the header still renders without the menu. */
async function loadChrome(): Promise<{ menu: Menu; products: Product[] }> {
  try {
    const [menu, products] = await Promise.all([getMenu(), getProducts()]);
    return { menu, products };
  } catch (err) {
    console.error("[chrome] could not load menu", err);
    return { menu: { departments: [] }, products: [] };
  }
}

export async function SiteHeader() {
  const { menu, products } = await loadChrome();
  const campaign = liveCampaign(products);

  const departments: NavDepartment[] = menu.departments.map((d) => ({
    slug: d.slug,
    name: d.name,
    href: departmentHref(d.slug, d.kind),
    blurb: d.blurb,
    count: d.count,
    countLabel: d.kind === "services" ? "Request a quote" : d.count ? `${d.count} in stock` : "",
    icon: <Icon name={d.icon} />,
    categories:
      d.kind === "services"
        ? []
        : d.categories.map((c) => ({ href: `/c/${d.slug}?category=${c.slug}`, name: c.name, count: c.count })),
    featured: d.featured,
    navLabel: d.navLabel,
    inBar: d.inBar,
    groups: d.groups.map((g) => {
      const href = (slug: string) => (d.kind === "services" ? "/services" : `/c/${d.slug}?category=${slug}`);
      const first = g.categories[0];
      return {
        name: g.name,
        count: g.count,
        // A heading alone links to its one category (or the department when the ERP sent no category).
        href: g.categories.length === 1 && first ? href(first.slug) : departmentHref(d.slug, d.kind),
        links: g.categories.map((c) => ({ href: href(c.slug), name: c.name, count: c.count })),
      };
    }),
  }));

  const links = NAV_LINKS.filter((l) => l.phase <= CURRENT_PHASE).map((l) => ({
    href: l.href,
    label: l.label,
    badge: "badge" in l && campaign ? l.badge : undefined,
  }));
  // Row 2, right: the offers. IT services is under All categories; Help is in the footer and the phone menu.
  const OFFER_ICONS: Record<string, string> = { "/deals": "tag", "/lipa-pole-pole": "calendar-days", "/trade-in": "arrow-right-arrow-left" };
  const offers = links.filter((l) => l.href in OFFER_ICONS).map((l) => ({ ...l, icon: <Icon name={OFFER_ICONS[l.href] ?? "tag"} /> }));

  return (
    <>
      {isMockMode() ? (
        <div className="sample-bar" role="note">
          Sample catalogue: this site is not connected to the Deed ERP. Prices and stock are examples.
        </div>
      ) : null}
      {campaign ? (
        <div className="campaign-bar">
          <div className="container">
            <span className="tag">{campaign.name}</span>
            <span>
              Up to {campaign.maxPct}% off {campaign.brands.slice(0, 2).join(" & ")}
            </span>
            <span className="ends">Ends in {formatTimeLeft(campaign.endsAt)}</span>
            <Link href="/deals">Shop the sale →</Link>
          </div>
        </div>
      ) : null}
      <HeaderNav
        logo={<Image src="/brand/deed-mark-navy.png" alt="Deed" width={559} height={329} priority sizes="60px" />}
        departments={departments}
        links={links}
        offers={offers}
        business={{ href: "/business", label: "For business", icon: <Icon name="building" /> }}
        popularSearches={POPULAR_SEARCHES}
        campaign={campaign ? { label: `${campaign.name} · up to ${campaign.maxPct}% off`, href: "/deals" } : undefined}
        whatsappHref={whatsappLink("Hello Deed, I have a question.")}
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
          shield: <Icon name="shield-halved" />,
        }}
        commerce={CURRENT_PHASE >= 2}
      />
    </>
  );
}

export async function SiteFooter() {
  const { menu } = await loadChrome();
  const productDepts = menu.departments.filter((d) => d.kind === "products").slice(0, 5);
  const year = new Date().getFullYear();
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <Image src="/brand/deed-logo-navy.png" alt="Deed Technologies" width={559} height={391} sizes="70px" />
            <p>Graded laptops with their test results shown, honest advice, and collection at a shop near you.</p>
            <p className="footer-contact">
              <a href={`mailto:${site.email}`}>{site.email}</a>
              <br />
              Call or WhatsApp <a href={whatsappLink("Hello Deed")}>{site.phoneDisplay}</a>
            </p>
          </div>
          <div>
            <h2>Shop</h2>
            <ul>
              {productDepts.map((d) => (
                <li key={d.slug}>
                  <Link href={`/c/${d.slug}`}>{d.name}</Link>
                </li>
              ))}
              <li>
                <Link href="/deals">Deals</Link>
              </li>
            </ul>
          </div>
          <div>
            <h2>Help</h2>
            <ul>
              <li>
                <Link href="/help">Help centre</Link>
              </li>
              <li>
                <Link href="/help/grades">Grade guide</Link>
              </li>
              <li>
                <Link href="/guides">Buying guides</Link>
              </li>
              <li>
                <Link href="/help#warranty">Warranty</Link>
              </li>
              <li>
                <Link href="/help#returns">Returns and refunds</Link>
              </li>
              <li>
                <Link href="/help#collection">Delivery and collection</Link>
              </li>
            </ul>
          </div>
          <div>
            <h2>Deed</h2>
            <ul>
              <li>
                <Link href="/services">IT services</Link>
              </li>
              <li>
                <Link href="/xpress">Deed Xpress points</Link>
              </li>
              <li>
                <Link href="/xpress#agent">Become an agent</Link>
              </li>
              <li>
                <Link href="/business">For business</Link>
              </li>
              <li>
                <Link href="/help#contact">Contact us</Link>
              </li>
              <li>
                <Link href="/privacy">Privacy</Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="footer-legal">
          <span>
            © {year} Deed Technologies Ltd · Nairobi · All prices in KES and include VAT · Tax invoices issued through KRA eTIMS
          </span>
          <span>
            Instagram @{site.social.instagram} · TikTok @{site.social.tiktok}
          </span>
        </div>
      </div>
    </footer>
  );
}
