import Link from "@/components/StoreLink";

import { availability, currentPrice, productHref } from "@/lib/catalog";
import { type ChoiceSet, swatch } from "@/lib/choices";
import { formatKes } from "@/lib/format";
import type { Dict } from "@/lib/i18n";

/**
 * The colours or lengths an item comes in (lib/choices.ts). Each is its own product with its own page, so
 * picking one changes the photo, the price, the stock and the part number together, and the address can be
 * shared. The price shows on each when they differ; a sold-out one can still be opened, to be told when it's back.
 */
export function ProductChoices({ set, current, now, t }: { set: ChoiceSet; current: string; now: number; t: Dict["product"] }) {
  const chosen = set.items.find((i) => i.product.id === current);
  const prices = new Set(set.items.map((i) => currentPrice(i.product, now)));
  const heading = set.by === "colour" ? t.chooseColour : set.by === "length" ? t.chooseLength : t.chooseOption;
  return (
    <section className="pdp-choices" aria-label={heading}>
      <p className="pdp-choices-title">
        {heading}
        {chosen ? <>: <strong>{chosen.label}</strong></> : null}
      </p>
      <ul>
        {set.items.map(({ product, label, colour }) => {
          const a = availability(product);
          const on = product.id === current;
          const dot = swatch(colour);
          return (
            <li key={product.id}>
              <Link href={productHref(product)} replace scroll={false} prefetch={false} className={`choice${on ? " is-on" : ""}${a.orderable ? "" : " is-out"}`} aria-current={on ? "true" : undefined}>
                {dot ? <i className="choice-dot" style={{ background: dot }} aria-hidden="true" /> : null}
                <span className="choice-text">
                  {label}
                  {!a.orderable ? (
                    <small>{a.askForPrice ? t.choiceAsk : t.choiceOut}</small>
                  ) : prices.size > 1 ? (
                    <small>{formatKes(currentPrice(product, now))}</small>
                  ) : null}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
