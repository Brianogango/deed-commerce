import Link from "next/link";

import type { ProductPosterCard } from "@/lib/campaign-posters";

import { Icon } from "./Icon";
import { ShelfArrows } from "./ShelfArrows";

/**
 * A row of product posters from the ERP's campaigns (the deals page; the home page shows them as hero slides): the same pictures as the
 * shop's social posts. Tapping one opens that product's offer.
 */
export function PosterRow({ id, eyebrow, title, cards, contained = false }: { id: string; eyebrow: string; title: string; cards: ProductPosterCard[]; /** Already inside a .container. */ contained?: boolean }) {
  if (!cards.length) return null;
  return (
    <section className={contained ? "section poster-row-inline" : "section container"} aria-labelledby={`posters-${id}`}>
      <div className="section-head">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2 className="t-h2" id={`posters-${id}`}>
            {title}
          </h2>
        </div>
        {cards.length > 3 ? (
          <span className="section-actions">
            <ShelfArrows target={`posters-list-${id}`} prevIcon={<Icon name="chevron-left" />} nextIcon={<Icon name="chevron-right" />} />
          </span>
        ) : null}
      </div>
      <ul className="shelf poster-shelf" id={`posters-list-${id}`}>
        {cards.map((c) => (
          <li key={c.key}>
            <Link href={c.href} className="poster-card">
              {/* eslint-disable-next-line @next/next/no-img-element -- the ERP serves posters sized and cached */}
              <img src={c.url} alt={c.alt} width={c.width} height={c.height} loading="lazy" decoding="async" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
