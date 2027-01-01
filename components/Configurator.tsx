"use client";

import { type ReactNode, useActionState, useEffect, useId, useMemo, useRef, useState } from "react";

import { type Held, useCollectionDay } from "@/components/CollectWhen";
import { useLang } from "@/components/LangProvider";
import { collectLine, readyLine as readyWhen } from "@/lib/collection-labels";
import { lineVat } from "@/lib/business/vat";
import { type AddState, addToCartAction } from "@/app/[lang]/cart/actions";

import { useBuyRowAway } from "./useBuyRowAway";

interface Option {
  id: string;
  label: string;
  priceDelta: number;
  included: boolean;
  months?: number;
  detail?: string;
}
interface Group {
  id: string;
  label: string;
  kind: "part" | "care";
  options: Option[];
}
export interface AddOn {
  id: string;
  name: string;
  price: number;
  icon: ReactNode;
}

interface Props {
  t: ConfigText;
  basePrice: number;
  /** Normal price when a campaign is running, for the struck price. */
  referencePrice?: number;
  /** Campaign discount, for the pill beside the price. */
  discountPct?: number;
  groups: Group[];
  addOns: AddOn[];
  available: boolean;
  readyDays: number;
  locationName: string;
  /** Where the unit is (for "Collect today / Monday", components/CollectWhen.tsx). */
  held: Held;
  productName: string;
  serialMasked: string;
  pageUrl: string;
  whatsappNumber: string;
  icons: { whatsapp: ReactNode; store: ReactNode; shield: ReactNode; cart: ReactNode; check: ReactNode; chevron?: ReactNode };
  /** Rendered right under the price row (the bench test results on a renewed unit). */
  afterPrice?: ReactNode;
  /** Lipa Pole Pole box under the price: an example split and the link to start a plan. */
  lipa?: { amount: number; parts: number; href: string };
  /** "Or save for it with Lipa Pole Pole…", rendered by the page. */
  saveForIt?: ReactNode;
  /** The save heart, rendered by the page. */
  saveButton?: ReactNode;
  /** Phase 2: add to cart and pay by M-Pesa. Phase 1: order on WhatsApp. */
  commerce: boolean;
  productId: string;
}

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const kes = (n: number) => `KES ${KES.format(n)}`;
const deltaFor = (included: string) => (n: number) => (n === 0 ? included : `${n > 0 ? "+" : "−"} ${KES.format(Math.abs(n))}`);

export interface ConfigText {
  included: string;
  readyTomorrow: string;
  readyIn: string;
  inStock: string;
  msgIntro: string;
  msgSerial: string;
  msgPrice: string;
  forUpgrades: string;
  whichNeed: string;
  adding: string;
  addToCart: string;
  added: string;
  viewCart: string;
  held: string;
  questions: string;
  orderWhatsapp: string;
  confirmNote: string;
  buyThis: string;
  collectToday: string;
  buyMpesa: string;
  sold: string;
  delivery: string;
  careTitle: string;
  whatsCovered: string;
  monthsN: string;
  careIntro: string;
  careSummary: string;
  careSummaryOnly: string;
  lipa: { title: string; noInterest: string; from: string; topUps: string; how: string; start: string };
  totalCover: string;
  addToOrder: string;
  addToCartTotal: string;
  exactUnit: string;
  collectAt: string;
  /** "{when} at {l} · or get it delivered" */
  collectWhenAt: string;
  afterUpgrade: string;
  readyAt: string;
  excludesVat: string;
  quantity: string;
}

/**
 * The buy box on a renewed unit (§3, §14.4, A1.9).
 * - Hardware upgrades are segmented choices with their price change; choosing
 *   one means an ERP reconfiguration job, so collection moves to "Ready tomorrow".
 * - Deed Care+ extends the Deed warranty; it is sold with the unit and needs no
 *   workshop job.
 * - "Add to your order" puts suggested accessories in the cart as their own lines.
 * The button shows the running total; the cart and checkout re-check every price.
 */
export function Configurator(props: Props) {
  const { basePrice, referencePrice, discountPct, groups, addOns, available, readyDays, locationName, held, productName, serialMasked, pageUrl, whatsappNumber, icons, saveForIt, afterPrice, lipa, saveButton, commerce, productId, t } = props;
  const delta = deltaFor(t.included);
  const formId = useId();
  const [added, addAction, adding] = useActionState<AddState, FormData>(addToCartAction, { status: "idle" });
  useEffect(() => {
    if (added.status !== "added") return;
    void import("@/lib/fly").then(({ flyToCart, galleryPicture }) => flyToCart(galleryPicture())).catch(() => {});
    window.dispatchEvent(new CustomEvent("deed:cart", { detail: { count: added.count, added: [productId, ...extras] } }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [added]);
  // On wide screens the price and buy button stay in reach (a bar at the bottom) until the buy box itself is on screen.
  const buyRow = useRef<HTMLDivElement>(null);
  const away = useBuyRowAway(buyRow);
  const [choice, setChoice] = useState<Record<string, string>>(() =>
    Object.fromEntries(groups.map((g) => [g.id, g.options.find((o) => o.included)!.id])),
  );
  const [extras, setExtras] = useState<string[]>([]);

  const chosen = useMemo(() => groups.map((g) => ({ group: g, option: g.options.find((o) => o.id === choice[g.id])! })), [groups, choice]);
  const parts = chosen.filter((c) => c.group.kind !== "care");
  const care = chosen.find((c) => c.group.kind === "care");
  const careGroup = groups.find((g) => g.kind === "care");
  const partsExtra = parts.reduce((n, c) => n + c.option.priceDelta, 0);
  const price = basePrice + partsExtra;
  const addOnTotal = addOns.filter((a) => extras.includes(a.id)).reduce((n, a) => n + a.price, 0);
  const total = price + (care?.option.priceDelta ?? 0) + addOnTotal;
  const upgraded = parts.some((c) => !c.option.included);
  // The collection day from the shop's hours, holidays and cut-off; an upgrade takes its working days first.
  const lang = useLang();
  const day = useCollectionDay(held, upgraded ? Math.max(1, readyDays) : 0);
  const readyLine = upgraded ? (day ? `${readyWhen(day, lang)} · ${t.afterUpgrade}` : readyDays <= 1 ? t.readyTomorrow : t.readyIn.replace("{n}", String(readyDays))) : t.inStock;
  const whereLine = upgraded ? t.readyAt.replace("{r}", readyLine).replace("{l}", locationName) : day ? t.collectWhenAt.replace("{when}", collectLine(day, lang)).replace("{l}", locationName) : t.collectAt.replace("{l}", locationName);

  const message = [
    t.msgIntro,
    `${productName}`,
    t.msgSerial.replace("{s}", serialMasked.replace(/•/g, "")),
    ...chosen.filter((c) => !c.option.included).map((c) => `${c.group.label}: ${c.option.label} (${delta(c.option.priceDelta)})`),
    ...addOns.filter((a) => extras.includes(a.id)).map((a) => `+ ${a.name} (${kes(a.price)})`),
    t.msgPrice.replace("{p}", kes(total)),
    pageUrl,
  ].join("\n");

  return (
    <div className="configurator">
      {parts.map(({ group: g }, i) => (
        <fieldset key={g.id} className="segmented">
          <legend className="eyebrow segmented-legend">
            {g.label}
            {i === 0 ? <a href="/help#memory-and-storage">{t.whichNeed}</a> : null}
          </legend>
          <div className="segments" style={{ gridTemplateColumns: `repeat(${g.options.length}, minmax(0, 1fr))` }}>
            {g.options.map((o) => (
              <label key={o.id} className="segment">
                <input type="radio" name={g.id} value={o.id} checked={choice[g.id] === o.id} onChange={() => setChoice((c) => ({ ...c, [g.id]: o.id }))} disabled={!available} />
                <span className="segment-label">{o.label}</span>
                <span className="segment-delta">{delta(o.priceDelta)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      <div className="config-price" aria-live="polite">
        <span className="price">{kes(price)}</span>
        <span className="config-vat price-vat">{t.excludesVat}</span>
        {referencePrice && !upgraded ? <span className="price-was">{kes(referencePrice)}</span> : null}
        {discountPct && !upgraded ? <span className="deal-pill">−{discountPct}%</span> : null}
      </div>
      <p className="t-small t-muted" aria-live="polite">
        {kes(price + lineVat(price))} {lang === "sw" ? "pamoja na VAT" : "incl. VAT"}
      </p>
      {partsExtra !== 0 ? <p className="config-delta">{delta(partsExtra)} {t.forUpgrades}</p> : null}
      {afterPrice}
      {lipa && available ? (
        <details className="config-fold lipa-box">
          <summary className="config-fold-head">
            <span className="eyebrow">{t.lipa.title}</span>
            <span className="config-fold-note">
              {t.lipa.from} {kes(lipa.amount)} {t.lipa.topUps.replace("{n}", String(lipa.parts))} · {t.excludesVat} · {t.lipa.noInterest}
            </span>
            <span className="config-fold-chevron" aria-hidden="true">{icons.chevron ?? "›"}</span>
          </summary>
          <div className="config-fold-body">
            <p className="lipa-how">{t.lipa.from} {kes(Math.round((basePrice + lineVat(basePrice)) / lipa.parts))} {t.lipa.topUps.replace("{n}", String(lipa.parts))} {lang === "sw" ? "pamoja na VAT" : "incl. VAT"}</p>
            <p className="lipa-how">{t.lipa.how}</p>
            <a className="lipa-start" href={lipa.href}>
              {t.lipa.start} ›
            </a>
          </div>
        </details>
      ) : saveForIt ? (
        <p className="config-save">{saveForIt}</p>
      ) : null}

      {careGroup && available ? (
        <details className="config-fold">
          <summary className="config-fold-head">
            <span className="eyebrow">{t.careTitle}</span>
            <span className="config-fold-note">
              {(() => {
                const standard = careGroup.options.find((x) => x.included)?.months;
                const picked = care && !care.option.included ? care.option : null;
                if (picked) return `${picked.label} · ${t.monthsN.replace("{n}", String(picked.months ?? ""))} · +${kes(picked.priceDelta)}`;
                const cheapest = Math.min(...careGroup.options.filter((x) => !x.included).map((x) => x.priceDelta));
                return standard
                  ? Number.isFinite(cheapest)
                    ? t.careSummary.replace("{s}", String(standard)).replace("{p}", kes(cheapest))
                    : t.careSummaryOnly.replace("{s}", String(standard))
                  : t.careIntro;
              })()}
            </span>
            <span className="config-fold-chevron" aria-hidden="true">{icons.chevron ?? "›"}</span>
          </summary>
          <fieldset className="segmented config-fold-body">
          <legend className="visually-hidden">{t.careTitle}</legend>
          <p className="care-intro">
            <a href="/help#warranty">{t.whatsCovered}</a>
          </p>
          <div className="care-tiles">
            {careGroup.options.map((o) => {
              const standard = careGroup.options.find((x) => x.included)?.months;
              // Just the total: "18 months". The breakdown (standard 6 + 12) is in the tile's tooltip.
              const cover = o.months ? t.monthsN.replace("{n}", String(o.months)) : null;
              const coverTitle =
                o.included || !o.months || !standard ? undefined : t.totalCover.replace("{t}", String(o.months)).replace("{s}", String(standard)).replace("{x}", String(o.months - standard));
              return (
                <label key={o.id} className="care-tile">
                  <input type="radio" name={careGroup.id} value={o.id} checked={choice[careGroup.id] === o.id} onChange={() => setChoice((c) => ({ ...c, [careGroup.id]: o.id }))} />
                  <span className="care-radio" aria-hidden="true" />
                  <span className="care-body">
                    <span className="care-head">
                      <strong>{o.label}</strong>
                      <span className="care-delta">{o.included ? t.included : `+${kes(o.priceDelta)}`}</span>
                    </span>
                    {o.detail ? <span className="care-perks">{o.detail}</span> : null}
                    {cover ? (
                      <span className="care-cover" title={coverTitle}>
                        {icons.shield} {cover}
                      </span>
                    ) : null}
                  </span>
                </label>
              );
            })}
          </div>
          </fieldset>
        </details>
      ) : null}

      {addOns.length && available && commerce ? (
        // Folded like Deed Care+, so the price and Buy stay near the top on a phone; the line says what's in it.
        <details className="config-fold" open={extras.length > 0 ? true : undefined}>
          <summary className="config-fold-head">
            <span className="eyebrow">{t.addToOrder}</span>
            <span className="config-fold-note">
              {extras.length
                ? `${lang === "sw" ? `Umeongeza ${extras.length}` : `${extras.length} added`} · +${kes(addOns.filter((a) => extras.includes(a.id)).reduce((n, a) => n + a.price, 0))}`
                : `${lang === "sw" ? `Vitu ${addOns.length}, kuanzia` : `${addOns.length} extras from`} ${kes(Math.min(...addOns.map((a) => a.price)))}`}
            </span>
            <span className="config-fold-chevron" aria-hidden="true">{icons.chevron ?? "›"}</span>
          </summary>
        <fieldset className="segmented config-fold-body">
          <legend className="visually-hidden">{t.addToOrder}</legend>
          <div className="addon-tiles">
            {addOns.map((a) => (
              <label key={a.id} className="addon-tile">
                <input type="checkbox" value={a.id} checked={extras.includes(a.id)} onChange={(e) => setExtras((x) => (e.target.checked ? [...x, a.id] : x.filter((y) => y !== a.id)))} />
                <span className="addon-icon">{a.icon}</span>
                <span className="addon-text">
                  <strong>{a.name}</strong>
                  <span>{kes(a.price)}</span>
                </span>
                <span className="addon-check" aria-hidden="true">
                  {icons.check}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        </details>
      ) : null}

      {available && commerce ? (
        <form id={formId} action={addAction} className="stack-3">
          <input type="hidden" name="productId" value={productId} />
          {chosen.filter((c) => !c.option.included).map((c) => (
            <input key={c.option.id} type="hidden" name="upgrade" value={c.option.id} />
          ))}
          {extras.map((id) => (
            <input key={id} type="hidden" name="addon" value={id} />
          ))}
          <div className="buy-row" ref={buyRow}>
            <button type="submit" name="intent" value="cart" className="btn btn-primary btn-lg buy-main" disabled={adding} aria-busy={adding}>
              {icons.cart} {adding ? t.adding : t.addToCartTotal.replace("{p}", kes(total))}
            </button>
            {saveButton}
          </div>
          <p className="t-small t-muted">{t.exactUnit.replace("{s}", serialMasked)}</p>
          {added.status !== "idle" ? (
            <p className="t-small" role="status">
              {added.status === "added" ? (
                <>
                  {t.added} <a href="/cart">{t.viewCart}</a>
                </>
              ) : (
                <span style={{ color: "var(--error)" }}>{added.message}</span>
              )}
            </p>
          ) : null}
        </form>
      ) : available ? (
        <>
          <a className="btn btn-primary btn-lg btn-block" href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`} rel="noopener">
            {icons.whatsapp} {t.orderWhatsapp}
          </a>
          <p className="t-small t-muted" style={{ textAlign: "center" }}>
            {t.confirmNote}
          </p>
        </>
      ) : null}

      {available ? (
        <p className={`config-where${upgraded ? "" : " is-today"}`}>
          {icons.store} {whereLine}
        </p>
      ) : (
        <p className="config-where">{t.sold}</p>
      )}

      {available ? (
        <div className={`buy-bar product-purchase-bar${away ? " is-away" : ""}`} role="region" aria-label={t.buyThis}>
          <div className="buy-bar-price">
            <span className="price">{kes(total)} <small>{t.excludesVat}</small></span>
            <span>{upgraded ? readyLine : day ? collectLine(day, lang) : t.collectToday}</span>
          </div>
          {commerce ? (
            <>
              <button type="submit" form={formId} name="intent" value="cart" className="btn btn-outline buy-bar-cart" disabled={adding} aria-busy={adding}>
                {icons.cart} {t.addToCart}
              </button>
              <button type="submit" form={formId} name="intent" value="buy" className="btn btn-primary" disabled={adding} aria-busy={adding}>
                {t.buyMpesa}
              </button>
            </>
          ) : (
            <a className="btn btn-primary" href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`} rel="noopener">
              {icons.whatsapp} {t.orderWhatsapp}
            </a>
          )}
        </div>
      ) : null}
    </div>
  );
}

