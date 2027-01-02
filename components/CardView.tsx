"use client";

import { ClientIcon } from "./LangProvider";
import { QuickAdd } from "./QuickAdd";
import { SaveButton } from "./SaveButton";
import Link from "./StoreLink";
import { useLang } from "./LangProvider";
import { CARD_SIZES, cardSrc, cardSrcSet } from "@/lib/card-image";

/**
 * What one product card shows, worked out on the server (components/ProductCard.tsx).
 *
 * Speed (§17): a page sends every card twice, once as HTML and once as data for the browser. As a server component
 * that data was the card's whole markup, about 5 KB a card, and the home page has over a hundred. Drawn here, the
 * data is only these facts. Keep them short, and keep the product itself out of them.
 */
export interface CardData {
  id: string;
  href: string;
  /** Full name, for the link's title and the cart. */
  full: string;
  name: string;
  brand?: string;
  img?: { url: string; alt?: string; w: number; h: number };
  /** No photo and no drawing: the department's icon. */
  ph?: { icon: string; w: number };
  eager?: true;
  drawing?: true;
  deal?: number;
  tag: string;
  refurb?: true;
  vendorRefurb?: true;
  rating?: { avg: string; count: number };
  noKeyboard?: string;
  specs?: string;
  unit?: string;
  note?: { text: string; tone: string };
  choices?: { name: string; text: string; swatches?: string[] };
  /** null: "Ask for a price". */
  price: string | null;
  was?: string;
  from?: true;
  action?: "choose" | "add" | "notify";
  save?: true;
  stock: { text: string; tone: string };
  off?: true;
}

export function CardView({ c, prefetch }: { c: CardData; prefetch?: false }) {
  const sw = useLang() === "sw";
  return (
    <article className={`product-card${c.off ? " is-unavailable" : ""}`}>
      <div className="well">
        {c.img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            alt={c.img.alt ?? c.full}
            loading={c.eager ? "eager" : "lazy"}
            width={c.img.w}
            height={c.img.h}
            decoding="async"
            style={{ color: "transparent", width: "100%", height: "100%", objectFit: "contain" }}
            sizes={cardSrcSet(c.img.url) ? CARD_SIZES : undefined}
            srcSet={cardSrcSet(c.img.url)}
            src={cardSrc(c.img.url)}
          />
        ) : c.ph ? (
          <div className="ph" role="img" aria-label={`${c.full}: photo coming soon`}>
            <ClientIcon name={c.ph.icon} w={c.ph.w} />
          </div>
        ) : null}
        {c.drawing ? <span className="illustration-label">{sw ? "Mchoro" : "Illustration"}</span> : null}
        {c.deal ? <span className="deal-pill card-deal">{`−${c.deal}%`}</span> : null}
        <span className={`card-tag${c.vendorRefurb ? " is-outline" : ""}`} title={c.tag}>
          <ClientIcon name={c.refurb ? "recycle" : "box-open"} w={c.refurb ? 512 : 640} />
          <span className="card-tag-text">{c.tag}</span>
        </span>
        {c.save ? <SaveButton productId={c.id} variant="heart" icons={{ off: <ClientIcon name="heart" w={512} />, on: <ClientIcon name="heart-solid" w={512} /> }} /> : null}
      </div>
      <div className="body">
        <div className="card-top">
          {c.brand ? <span className="brand">{c.brand}</span> : <span />}
          {c.rating ? (
            <span className="rating">
              <ClientIcon name="star" w={576} />
              {c.rating.avg}
              <span className="visually-hidden">{sw ? ` kutoka maoni ${c.rating.count} ya wanunuzi waliothibitishwa` : ` from ${c.rating.count} verified reviews`}</span>
            </span>
          ) : null}
        </div>
        <h3 className="name">
          <Link href={c.href} prefetch={prefetch} title={c.full}>
            {c.name}
          </Link>
        </h3>
        {c.noKeyboard ? <strong className="card-disclosure">{c.noKeyboard}</strong> : null}
        {c.specs ? <span className="card-specs">{c.specs}</span> : null}
        {c.unit ? <span className="unit-condition">{c.unit}</span> : null}
        {c.note ? <span className={`card-note is-${c.note.tone}`}>{c.note.text}</span> : null}
        {c.choices ? (
          <span className="card-choices">
            {c.choices.swatches ? (
              <span className="card-swatches" aria-hidden="true">
                {c.choices.swatches.map((s, i) => (
                  <i key={i} style={{ background: s }} />
                ))}
              </span>
            ) : null}
            {c.choices.text}
          </span>
        ) : null}
        <div className="foot">
          {c.price === null ? (
            <span className="price-stack">
              <span className="price price-ask" style={{ fontSize: 15, color: "var(--muted)" }}>
                {sw ? "Uliza bei" : "Ask for a price"}
              </span>
            </span>
          ) : (
            <span className="price-stack" style={{ display: "inline-flex", flexDirection: "column", gap: 2 }}>
              <span className="price">
                {c.from ? <span className="price-from">{sw ? "Kuanzia " : "From "}</span> : null}
                {c.price}
              </span>
              {c.was ? (
                <span className="price-was">
                  <span className="visually-hidden">{sw ? "Bei ya kawaida " : "Normal price "}</span>
                  {c.was}
                </span>
              ) : null}
            </span>
          )}
          {c.action === "choose" && c.choices ? (
            // Several colours or lengths: the customer picks one first, so nothing is added for them.
            <Link href={c.href} className="card-notify" prefetch={false} aria-label={sw ? `Chagua ${c.choices.name}` : `Choose ${c.choices.name}`}>
              <ClientIcon name="list" w={512} />
              <span className="card-notify-text">{sw ? "Chagua" : "Choose"}</span>
            </Link>
          ) : c.action === "add" ? (
            <QuickAdd productId={c.id} name={c.full} cartIcon={<ClientIcon name="cart-shopping" w={576} />} doneIcon={<ClientIcon name="check" w={448} />} />
          ) : c.action === "notify" ? (
            // Sold out: Notify me lives on the product page (one SMS when it's back); the card leads there.
            <Link href={`${c.href}#notify`} className="card-notify" prefetch={false} aria-label={sw ? "Nijulishe ikirudi" : "Notify me when it's back"} title={sw ? "Nijulishe ikirudi" : "Notify me when it's back"}>
              <ClientIcon name="bell" w={448} />
              <span className="card-notify-text">{sw ? "Nijulishe" : "Notify me"}</span>
            </Link>
          ) : null}
        </div>
        <div className="card-meta">
          <span>{sw ? "Bila VAT" : "excl. VAT"}</span>
          {/* Show the ERP lead time for items ordered in. */}
          <span className={`stock stock-${c.stock.tone}`}>{c.stock.text}</span>
        </div>
      </div>
    </article>
  );
}
