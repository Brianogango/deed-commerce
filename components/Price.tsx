import { activeCampaign } from "@/lib/catalog";
import type { Product } from "@/lib/erp/types";
import { formatKes } from "@/lib/format";

/** Price in KES with the normal price struck through during a campaign (§4). */
export function Price({ product, size, now }: { product: Product; size?: number; now?: number }) {
  const c = activeCampaign(product, now);
  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 2 }}>
      <span className="price" style={size ? { fontSize: size } : undefined}>
        {formatKes(c?.dealPrice ?? product.price)}
      </span>
      {c ? (
        <span className="price-was">
          <span className="visually-hidden">Normal price </span>
          {formatKes(c.referencePrice)}
        </span>
      ) : null}
    </span>
  );
}
