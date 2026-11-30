import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";

import { Configurator } from "@/components/Configurator";
import { Icon } from "@/components/Icon";
import { CompareToggle } from "@/components/compare/CompareToggle";
import { RecordView } from "@/components/compare/RecentlyViewed";
import { SaveButton } from "@/components/SaveButton";
import { JsonLd } from "@/components/JsonLd";
import { ProductReviews } from "@/components/reviews/ProductReviews";
import { ProductCard } from "@/components/ProductCard";
import { Gallery, SpecsTable, SummaryTiles, WorksWith } from "@/components/ProductSections";
import { ProductImage } from "@/components/ProductImage";
import { UnitPassport } from "@/components/UnitPassport";
import { activeCampaign, availability, currentPrice, productHref } from "@/lib/catalog";
import { getProductBySlug, getProducts } from "@/lib/erp/client";
import { formatKes } from "@/lib/format";
import { absoluteUrl, CURRENT_PHASE, site, whatsappLink } from "@/lib/site";
import { productLd } from "@/lib/structured-data";

export const revalidate = 3600;

export async function generateStaticParams() {
  return (await getProducts()).filter((p) => p.mode === "deed_renewed").map((p) => ({ slug: p.slug }));
}

const GRADE_WORDS = { A: "like new", B: "light marks", C: "visible wear" } as const;

export async function generateMetadata({ params }: PageProps<"/renewed/[slug]">): Promise<Metadata> {
  const product = await getProductBySlug((await params).slug);
  if (!product?.unit) return {};
  const pp = product.unit.passport;
  return {
    title: product.seoTitle ?? `${product.name} · Renewed, Grade ${pp.grade}`,
    description:
      product.seoDescription ??
      `Tested renewed ${product.name}, Grade ${pp.grade}. Battery ${pp.batteryHealthPct}%, SSD ${pp.storageHealthPct}%, ${pp.checks.filter((c) => c.passed).length} of ${pp.checks.length} checks passed. ${formatKes(product.price)} with a 6-month Deed warranty.`,
    alternates: { canonical: productHref(product) },
  };
}

/**
 * Deed-tested renewed product page (A1.9): evidence first, then the build,
 * then one clear way to pay. It sells one exact unit (§3: unit listing).
 */
export default async function RenewedPage({ params }: PageProps<"/renewed/[slug]">) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  if (product.mode !== "deed_renewed" || !product.unit) permanentRedirect(productHref(product));

  const now = Date.now();
  const unit = product.unit;
  const pp = unit.passport;
  const campaign = activeCampaign(product, now);
  const avail = availability(product);
  const all = await getProducts();
  const similar = all
    .filter((p) => p.id !== product.id && p.mode === "deed_renewed" && p.unit?.available)
    .sort((a, b) => Number(b.unit?.passport.grade === pp.grade) - Number(a.unit?.passport.grade === pp.grade) || Math.abs(a.price - product.price) - Math.abs(b.price - product.price))
    .slice(0, 4);
  const worksWith = product.worksWith.map((id) => all.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <div className="container">
      <Link href="/c/laptops?category=renewed-laptops" className="back-link">
        <Icon name="arrow-left" /> Back to renewed laptops
      </Link>

      <div className="pdp">
        <div className="gallery-wrap">
        <Gallery
          product={product}
          badge={<span className={`badge badge-grade${pp.grade === "A" ? " badge-grade-a" : ""}`}>Grade {pp.grade}</span>}
          caption={`Photos of this exact laptop, serial ${pp.serialMasked}, taken after testing.`}
        />
          {CURRENT_PHASE >= 2 ? <SaveButton productId={product.id} variant="heart" icons={{ off: <Icon name="heart" />, on: <Icon name="heart-solid" /> }} /> : null}
        </div>

        <div className="pdp-info">
          <p className="eyebrow">{product.categoryName.replace("Renewed ", "")} · Renewed</p>
          <h1 className="t-h1 pdp-title">{product.name}</h1>
          {product.description ? <p className="t-body2">{product.description}</p> : null}

          <SummaryTiles
            tiles={[
              { label: "Grade", value: `${pp.grade} · ${GRADE_WORDS[pp.grade]}` },
              { label: "Battery", value: `${pp.batteryHealthPct}% health` },
              { label: "Warranty", value: `${product.warranty.months} months` },
            ]}
          />

          {avail.orderable ? (
            <Configurator
              basePrice={campaign?.dealPrice ?? product.price}
              referencePrice={campaign?.referencePrice}
              groups={unit.upgrades}
              available={unit.available}
              readyDays={unit.upgradeReadyDays}
              productName={product.name}
              serialMasked={pp.serialMasked}
              pageUrl={absoluteUrl(productHref(product))}
              whatsappNumber={site.whatsapp}
              warrantyLabel={`${product.warranty.months}-month Deed warranty`}
              commerce={CURRENT_PHASE >= 2}
              productId={product.id}
              icons={{
                cart: <Icon name="cart-shopping" />,
                whatsapp: <Icon name="whatsapp" />,
                location: <Icon name="location-dot" />,
                truck: <Icon name="truck-fast" />,
                shield: <Icon name="shield-halved" />,
              }}
            />
          ) : (
            <div className="sold card">
              <span className="badge badge-soft">Out of stock</span>
              <p>
                <strong>This unit has been sold.</strong> Get a WhatsApp message when another Grade {pp.grade} {product.name.split(" — ")[0]} is tested.
              </p>
              <a className="btn btn-secondary btn-block" href={whatsappLink(`Hello Deed, please tell me when another Grade ${pp.grade} ${product.name.split(" — ")[0]} is in stock.`)}>
                <Icon name="whatsapp" /> Notify me
              </a>
            </div>
          )}

          <div className="product-actions">
            {CURRENT_PHASE >= 2 ? <SaveButton productId={product.id} variant="link" icons={{ off: <Icon name="heart" />, on: <Icon name="heart-solid" /> }} /> : null}
            <CompareToggle productId={product.id} icon={<Icon name="scale-balanced" />} />
          </div>
          <RecordView productId={product.id} />
          {avail.orderable && CURRENT_PHASE >= 3 ? (
            <Link href="/trade-in" className="card trade-row">
              <Icon name="arrow-right-arrow-left" />
              <span>
                <strong>Trading in?</strong> Get an offer for your old laptop in a minute and take it off this order as store credit.
              </span>
              <span className="text-link">Value it ›</span>
            </Link>
          ) : null}

          {!avail.orderable && similar.length ? (
            <div>
              <p className="eyebrow" style={{ color: "var(--muted)", marginBottom: 6 }}>
                Similar, in stock
              </p>
              <ul className="similar-rows">
                {similar.slice(0, 3).map((p) => (
                  <li key={p.id}>
                    <span className="mini-well">
                      <ProductImage product={p} sizes="56px" />
                    </span>
                    <span className="similar-text">
                      <Link href={productHref(p)}>
                        {p.name.split(" — ")[0]} · Grade {p.unit?.passport.grade}
                      </Link>
                      <span className="t-small t-muted">{p.name.split(" — ")[1]}</span>
                    </span>
                    <span className="price">{formatKes(currentPrice(p, now))}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {avail.orderable ? (
            <p className="t-small t-muted">
              Collect from {unit.locationName}, or get it delivered in Nairobi.
              {CURRENT_PHASE >= 3 ? (
                <>
                  {" "}
                  Or save for this specification with <Link href={`/lipa-pole-pole?product=${product.id}`}>Lipa Pole Pole</Link> and collect when it&apos;s paid.
                </>
              ) : null}
            </p>
          ) : null}
        </div>
      </div>

      <UnitPassport passport={pp} />

      <SpecsTable product={product} />

      <WorksWith items={worksWith} now={now} />
      <ProductReviews product={product} />

      {similar.length && avail.orderable ? (
        <section className="section" aria-labelledby="similar">
          <h2 className="t-h2" id="similar" style={{ marginBottom: 20 }}>
            Similar tested laptops
          </h2>
          <div className="shelf">
            {similar.map((p) => (
              <ProductCard key={p.id} product={p} now={now} />
            ))}
          </div>
        </section>
      ) : null}

      <JsonLd data={productLd(product, now)} />
    </div>
  );
}
