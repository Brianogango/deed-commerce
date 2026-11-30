import { Stars } from "@/components/reviews/Stars";
import type { Product } from "@/lib/erp/types";
import { publishedReviews } from "@/lib/reviews";

const month = (d: Date) => d.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "Africa/Nairobi" });

/**
 * Verified-buyer reviews on a product page (§12). Only moderated reviews from
 * customers who received the item; the score is worked out from them alone.
 */
export async function ProductReviews({ product }: { product: Product }) {
  const r = await publishedReviews(product);
  const model = product.name.split(" — ")[0];
  return (
    <section className="section reviews" aria-labelledby="reviews-title">
      <h2 className="t-h3" id="reviews-title" style={{ marginBottom: 14 }}>
        Reviews
      </h2>
      {r.count ? (
        <div className="reviews-grid">
          <div className="card reviews-score">
            <span className="reviews-avg">{r.average.toFixed(1)}</span>
            <Stars value={r.average} size={18} />
            <span className="t-small t-muted">
              {r.count} verified {r.count === 1 ? "buyer" : "buyers"}
              {r.pooled ? ` of the ${model}` : ""}
            </span>
            <ul className="reviews-bars" aria-label="Ratings breakdown">
              {r.byStars.map((b) => (
                <li key={b.stars}>
                  <span className="t-small">{b.stars}★</span>
                  <span className="reviews-bar" aria-hidden="true">
                    <span style={{ transform: `scaleX(${r.count ? b.count / r.count : 0})` }} />
                  </span>
                  <span className="t-small t-muted">{b.count}</span>
                </li>
              ))}
            </ul>
          </div>
          <ul className="reviews-list">
            {r.reviews.map((x) => (
              <li key={x.id} className="card">
                <Stars value={x.rating} />
                <strong className="reviews-title">{x.title}</strong>
                <p className="t-body2">{x.body}</p>
                <span className="t-small t-muted">
                  {x.displayName} · <span className="t-success">Verified buyer</span> · {month(x.createdAt)}
                  {r.pooled ? ` · ${x.productName.split(" · ").slice(1).join(" · ")}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="t-body2 card" style={{ padding: 20 }}>
          No reviews yet. Only customers who bought {r.pooled ? `a ${model}` : "this"} from Deed can review it, once they have it.
        </p>
      )}
    </section>
  );
}
