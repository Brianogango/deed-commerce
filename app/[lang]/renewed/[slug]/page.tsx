import type { Metadata } from "next";
import { lipaExample } from "@/lib/lipa-example";
import { hasBrand } from "@/lib/erp/from-erp";
import Link from "@/components/StoreLink";
import { notFound, permanentRedirect } from "next/navigation";

import { Configurator } from "@/components/Configurator";
import { Icon } from "@/components/Icon";
import { ProductCategory } from "@/components/ProductCategory";
import { CompareToggle } from "@/components/compare/CompareToggle";
import { RecordView } from "@/components/compare/RecordView";
import { SaveButton } from "@/components/SaveButton";
import { NotifyBack } from "@/components/saved/NotifyBack";
import { JsonLd } from "@/components/JsonLd";
import { ProductReviews } from "@/components/reviews/ProductReviews";
import { ProductCard } from "@/components/ProductCard";
import { setupFor } from "@/lib/recommend";
import { CompleteSetup, DetailTabs, Gallery, KeySpecs, ProductDetails, WorksWith } from "@/components/ProductSections";
import { ProductImage } from "@/components/ProductImage";
import { UnitPassport } from "@/components/UnitPassport";
import { heldAt } from "@/lib/collection";
import { renewedName } from "@/lib/page-title";
import { activeCampaign, availability, configLabel, currentPrice, discountPct, modelKey, modelPage, oneCardPerModel, productHref, siblingUnits, titleParts } from "@/lib/catalog";
import { getDeliveryRates, getLocations, getMenu, getProductBySlug, getProducts } from "@/lib/erp/client";
import { formatKes, formatLongDate, formatRuntime } from "@/lib/format";
import { absoluteUrl, CURRENT_PHASE, site, whatsappLink } from "@/lib/site";
import { localePath, pageMeta, productShareImage } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { productLd } from "@/lib/structured-data";

export const revalidate = 3600;

// Product pages are built on their first visit and then cached, not all at once at build time: a build
// would otherwise ask the ERP for every product in both languages, far beyond its per-key request limit.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/renewed/[slug]">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  const product = await getProductBySlug((await params).slug, true);
  if (!product?.unit) return {};
  const pp = product.unit.passport;
  // One canonical page per model: the unit its listing card shows (see modelPage).
  const canonical = modelPage(product, await getProducts());
  return {
    title: (lang === "en" && product.seoTitle) || t.renewed.metaTitle(renewedName(product), pp.grade),
    description:
      (lang === "en" && product.seoDescription) ||
      t.renewed.metaDescription(renewedName(product), pp.grade, pp.batteryHealthPct, pp.storageHealthPct, pp.checks.filter((c) => c.passed).length, pp.checks.length, formatKes(currentPrice(product))),
    ...pageMeta(lang, productHref(product), { image: productShareImage(product.images, product.name) }),
    ...(canonical.id !== product.id ? { alternates: pageMeta(lang, productHref(canonical)).alternates } : {}),
  };
}

/**
 * Deed-tested renewed product page (A1.9): evidence first, then the build,
 * then one clear way to pay. It sells one exact unit (§3: unit listing).
 */
export default async function RenewedPage({ params }: PageProps<"/[lang]/renewed/[slug]">) {
  const { lang, t: d } = await pageLang(params);
  const t = d.renewed;
  const { slug } = await params;
  const product = await getProductBySlug(slug, true);
  if (!product) notFound();
  if (product.mode !== "deed_renewed" || !product.unit || product.slug !== slug) permanentRedirect(localePath(lang, productHref(product)));

  const now = Date.now();
  const unit = product.unit;
  const pp = unit.passport;
  const passed = pp.checks.filter((c) => c.passed).length;
  const campaign = activeCampaign(product, now);
  const avail = availability(product, lang);
  const all = await getProducts();
  const department = (await getMenu()).departments.find((d) => d.slug === product.departmentSlug);
  // Where the customer collects: the shop offered at checkout, not the stock room the unit sits in
  // ("Collect at Deed warehouse" when collection is at the shop on Kenyatta Avenue).
  const collectPoint = (await getLocations().catch(() => [])).find((l) => l.kind === "shop");
  // The other tested units of this model and configuration: the customer picks the exact machine.
  const siblings = siblingUnits(product, all, now);
  // Units of one model can differ in memory or storage: then each row says which it has.
  const showConfig = new Set([product, ...siblings].map(configLabel)).size > 1;
  // When units cost the same, say what sets them apart: the healthiest battery and the best condition.
  const pool = [product, ...siblings];
  const topBattery = Math.max(...pool.map((p) => p.unit?.passport.batteryHealthPct ?? 0));
  const GRADE_ORDER = ["A+", "A", "B", "C", "D"];
  const topGrade = pool.map((p) => p.unit?.passport.grade ?? "").sort((a, b) => GRADE_ORDER.indexOf(a) - GRADE_ORDER.indexOf(b))[0];
  const distinct = (pred: (p: (typeof pool)[number]) => boolean) => pool.filter(pred).length < pool.length;
  const badgeFor = (p: (typeof pool)[number]) => {
    const pp2 = p.unit!.passport;
    const out: string[] = [];
    if (pp2.batteryHealthPct === topBattery && distinct((x) => x.unit?.passport.batteryHealthPct === topBattery)) out.push(t.bestBattery);
    if (pp2.grade === topGrade && distinct((x) => x.unit?.passport.grade === topGrade)) out.push(t.bestCondition);
    return out;
  };
  // Similar: other models only (this model's units are in the picker), one card each.
  const similar = oneCardPerModel(
    all
      .filter((p) => p.mode === "deed_renewed" && p.unit?.available && modelKey(p) !== modelKey(product))
      .sort((a, b) => Number(b.unit?.passport.grade === pp.grade) - Number(a.unit?.passport.grade === pp.grade) || Math.abs(a.price - product.price) - Math.abs(b.price - product.price)),
    now,
  ).slice(0, 4);
  const worksWith = product.worksWith.map((id) => all.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => Boolean(p));
  const ADD_ON_ICONS: Record<string, string> = { Earbuds: "headphones", Headphones: "headphones" };
  const addOns = product.addOnIds
    .map((id) => all.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p) && availability(p!).orderable)
    .slice(0, 3)
    .map((p) => ({ id: p.id, name: p.name, price: currentPrice(p, now), icon: <Icon name={ADD_ON_ICONS[p.attributes.type ?? ""] ?? "box-open"} /> }));

  const bench = (
    <section className="bench" aria-labelledby="bench-title">
      <div className="bench-head">
        <h2 className="t-h3" id="bench-title">
          {t.benchEyebrow}
        </h2>
        <a href="#passport" className="text-link">
          {t.benchReport} <Icon name="chevron-down" />
        </a>
      </div>
      <dl className="bench-tiles">
        <div className={`bench-tile grade-${pp.grade.toLowerCase()}`}>
          <dt>{t.grade}</dt>
          <dd>
            <strong>{pp.grade}</strong>
            <span>{t.gradeWords[pp.grade] ?? ""}</span>
          </dd>
        </div>
        <div className="bench-tile">
          <dt>{t.benchBattery}</dt>
          <dd title={t.batteryMeans}>
            <strong>{pp.batteryHealthPct}%</strong>
            {/* The measured runtime when the bench recorded one; otherwise what the percentage means in plain words. */}
            <span>{pp.batteryRuntimeMinutes ? formatRuntime(pp.batteryRuntimeMinutes, lang) : t.batteryWords(pp.batteryHealthPct)}</span>
          </dd>
        </div>
        {pp.storageHealthPct != null ? (
          <div className="bench-tile">
            <dt>{t.benchStorage}</dt>
            <dd>
              <strong>{pp.storageHealthPct}%</strong>
            </dd>
          </div>
        ) : null}
        <div className="bench-tile">
          <dt>{t.benchChecks}</dt>
          <dd>
            <strong>
              {passed}/{pp.checks.length}
            </strong>
          </dd>
        </div>
      </dl>
      <p className="bench-foot t-small">
        <Icon name="shield-halved" /> {t.benchTested(formatLongDate(pp.testedAt, lang), pp.technician)} · {t.featWarranty(product.warranty.months)}
      </p>
    </section>
  );

  return (
    <div className="container">
      <Link href="/renewed" className="back-link">
        <Icon name="arrow-left" /> {lang === "sw" ? "Rudi kwenye laptop zilizopimwa" : "Back to renewed laptops"}
      </Link>

      <div className="pdp pdp-renewed">
        <div className="gallery-wrap">
          <Gallery product={product} badge={campaign ? <span className="deal-pill">−{discountPct(campaign)}%</span> : undefined} modelCaption={t.modelCaption} />
          <span className="pdp-tag">
            <Icon name="rotate-left" /> {t.renewed}
          </span>
        </div>

        <div className="pdp-info">
          {/* The model as the heading, the build once under it (the full name stays the page title). */}
          <h1 className="t-h1 pdp-title">
            {titleParts(product.name).model}
            {titleParts(product.name).build ? <span className="pdp-build">{titleParts(product.name).build}</span> : null}
          </h1>
          {/* "Renewed" is on the picture and the bench results (with "See the full report") follow the price, so only the grade here. */}
          <div className="pdp-tags">
            <span className={`pdp-tag-inline grade-${pp.grade.toLowerCase()}`}>
              {t.grade} {pp.grade}
            </span>
          </div>

          {/* Bench results sit under the price inside the buy box; shown here only when the unit can't be bought. */}
          {!avail.orderable ? bench : null}


          {avail.orderable ? (
            <Configurator
              basePrice={campaign?.dealPrice ?? product.price}
              referencePrice={campaign?.referencePrice}
              discountPct={campaign ? discountPct(campaign) : undefined}
              groups={unit.upgrades}
              addOns={addOns}
              available={unit.available}
              readyDays={unit.upgradeReadyDays}
              locationName={collectPoint?.name ?? unit.locationName}
              held={heldAt(product)}
              productName={product.name}
              serialMasked={pp.serialMasked}
              pageUrl={absoluteUrl(productHref(product))}
              whatsappNumber={site.whatsapp}
              afterPrice={
                <>
                  {bench}
                  <KeySpecs product={product} />
                </>
              }
              t={d.config}
              commerce={CURRENT_PHASE >= 2}
              productId={product.id}
              lipa={CURRENT_PHASE >= 3 && lipaExample(campaign?.dealPrice ?? product.price) ? { ...lipaExample(campaign?.dealPrice ?? product.price)!, href: `/lipa-pole-pole?product=${product.id}` } : undefined}
              saveForIt={
                CURRENT_PHASE >= 3 ? (
                  <>
                    {t.orSave} <Link href={`/lipa-pole-pole?product=${product.id}`}>Lipa Pole Pole</Link> {t.andCollect}
                  </>
                ) : undefined
              }
              saveButton={CURRENT_PHASE >= 2 ? <SaveButton productId={product.id} variant="heart" icons={{ off: <Icon name="heart" />, on: <Icon name="heart-solid" /> }} /> : undefined}
              icons={{
                cart: <Icon name="cart-shopping" />,
                whatsapp: <Icon name="whatsapp" />,
                store: <Icon name="store" />,
                shield: <Icon name="shield-halved" />,
                check: <Icon name="check" />,
                chevron: <Icon name="chevron-down" />,
              }}
            />
          ) : (
            <div className="sold card">
              <span className="badge badge-soft">{t.outOfStock}</span>
              <p>
                <strong>{t.soldTitle}</strong> {t.soldText(pp.grade, product.name.split(" — ")[0]!)}
              </p>
              {CURRENT_PHASE >= 2 ? (
                <div id="notify" className="notify-anchor">
                  <NotifyBack productId={product.id} icon={<Icon name="bell" />} />
                </div>
              ) : (
                <a className="btn btn-secondary btn-block" href={whatsappLink(t.notifyMessage(pp.grade, product.name.split(" — ")[0]!))}>
                  <Icon name="whatsapp" /> {t.notify}
                </a>
              )}
            </div>
          )}

          {siblings.length ? (
            <section className="unit-picker" aria-labelledby="unit-picker-title">
              <h2 className="t-h3" id="unit-picker-title">
                {t.pickerTitle(siblings.length + 1)}
              </h2>
              <ul>
                <li className="is-current" aria-current="page">
                  <span className="unit-picker-grade">{t.grade} {pp.grade}</span>
                  {showConfig ? <span className="unit-picker-config">{configLabel(product)}</span> : null}
                  <span>{t.pickerBattery(pp.batteryHealthPct)}</span>
                  {badgeFor(product).map((b) => (
                    <span key={b} className="unit-picker-best">{b}</span>
                  ))}
                  <span className="unit-picker-serial">{pp.serialMasked}</span>
                  <strong>{formatKes(currentPrice(product, now))}</strong>
                </li>
                {siblings.slice(0, 11).map((s) => (
                  <li key={s.id}>
                    <Link href={productHref(s)} prefetch={false}>
                      <span className="unit-picker-grade">{t.grade} {s.unit!.passport.grade}</span>
                      {showConfig ? <span className="unit-picker-config">{configLabel(s)}</span> : null}
                      <span>{t.pickerBattery(s.unit!.passport.batteryHealthPct)}</span>
                      {badgeFor(s).map((b) => (
                        <span key={b} className="unit-picker-best">{b}</span>
                      ))}
                      <span className="unit-picker-serial">{s.unit!.passport.serialMasked}</span>
                      <strong>{formatKes(currentPrice(s, now))}</strong>
                    </Link>
                  </li>
                ))}
              </ul>
              {siblings.length > 11 ? <p className="t-small t-muted">{t.pickerMore(siblings.length - 11)}</p> : null}
            </section>
          ) : null}

          {!avail.orderable ? <KeySpecs product={product} /> : null}

          <div className="pdp-meta">
            {hasBrand(product) ? (
              <span>
                {t.brandLabel} <Link href={`/brands/${product.brandSlug}`}>{product.brand}</Link>
              </span>
            ) : null}
            <ProductCategory product={product} department={department} lang={lang} />
            <span className="pdp-share">
              {t.share}
              <a href={`https://wa.me/?text=${encodeURIComponent(`${product.name} ${absoluteUrl(productHref(product))}`)}`} rel="noopener" aria-label={t.shareOn("WhatsApp")}>
                <Icon name="whatsapp" />
              </a>
              <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(absoluteUrl(productHref(product)))}`} rel="noopener">
                Facebook
              </a>
              <a href={`https://x.com/intent/post?url=${encodeURIComponent(absoluteUrl(productHref(product)))}`} rel="noopener">
                X
              </a>
              <button type="button" className="link-plain" data-copy-link data-copied={lang === "sw" ? "Kimenakiliwa" : "Copied"}>
                <Icon name="link" /> {t.copyLink}
              </button>
            </span>
            <CompareToggle productId={product.id} icon={<Icon name="scale-balanced" />} />
          </div>
          <RecordView productId={product.id} />
          {avail.orderable && CURRENT_PHASE >= 3 ? (
            <Link href="/trade-in" className="card trade-row">
              <Icon name="arrow-right-arrow-left" />
              <span>
                <strong>{t.tradeTitle}</strong> {t.tradeText}
              </span>
              <span className="text-link">{t.valueIt}</span>
            </Link>
          ) : null}

          {!avail.orderable && similar.length ? (
            <div>
              <p className="eyebrow" style={{ color: "var(--muted)", marginBottom: 6 }}>
                {t.similarInStock}
              </p>
              <ul className="similar-rows">
                {similar.slice(0, 3).map((p) => (
                  <li key={p.id}>
                    <span className="mini-well">
                      <ProductImage product={p} sizes="56px" />
                    </span>
                    <span className="similar-text">
                      <Link href={productHref(p)}>
                        {p.name.split(" — ")[0]} · {t.grade} {p.unit?.passport.grade}
                      </Link>
                      <span className="t-small t-muted">{p.name.split(" — ")[1]}</span>
                    </span>
                    <span className="price">{formatKes(currentPrice(p, now))}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>

      <UnitPassport passport={pp} />

      {/* The configurator already offers the ERP's add-ons for this unit; the setup adds the rest. */}
      <CompleteSetup product={product} all={all} now={now} exclude={addOns.map((a) => a.id)} />

      {/* The unit passport above says what's with this unit; the box list is for sealed products. */}
      <DetailTabs details={<ProductDetails product={product} showBox={false} />} reviews={<ProductReviews product={product} />} />

      {/* Anything already offered above (add-ons, the setup) isn't listed again. */}
      <WorksWith items={worksWith.filter((w) => !addOns.some((a) => a.id === w.id) && !setupFor(product, all, now).some((i) => i.product.id === w.id))} now={now} />

      {similar.length && avail.orderable ? (
        <section className="section" aria-labelledby="similar">
          <h2 className="t-h2" id="similar" style={{ marginBottom: 20 }}>
            {t.similarTitle}
          </h2>
          <div className="shelf">
            {similar.map((p) => (
              <ProductCard key={p.id} product={p} now={now} />
            ))}
          </div>
        </section>
      ) : null}

      <JsonLd data={productLd(product, now, await getDeliveryRates().catch(() => []))} />
    </div>
  );
}
