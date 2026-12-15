import { activeCampaign, availability } from "@/lib/catalog";
import type { Product } from "@/lib/erp/types";
import { formatKes } from "@/lib/format";
import { getRequestLang } from "@/lib/i18n/request";

/** Price in KES with the normal price struck through during a campaign (§4). */
/** from: this card stands for several units or builds, so the price is the lowest one ("From KES 21,500"). */
export function Price({ product, size, now, from }: { product: Product; size?: number; now?: number; from?: boolean }) {
  const c = activeCampaign(product, now);
  const sw = getRequestLang() === "sw";
  // Normally ordered in, but no vendor has a current price or stock: no price is shown (§4).
  if (availability(product).askForPrice) {
    return (
      <span className="price-stack">
        <span className="price price-ask" style={size ? { fontSize: Math.round(size * 0.7) } : { fontSize: 15, color: "var(--muted)" }}>
          {sw ? "Uliza bei" : "Ask for a price"}
        </span>
      </span>
    );
  }
  return (
    <span className="price-stack" style={{ display: "inline-flex", flexDirection: "column", gap: 2 }}>
      <span className="price" style={size ? { fontSize: size } : undefined}>
        {from ? <span className="price-from">{sw ? "Kuanzia " : "From "}</span> : null}
        {formatKes(c?.dealPrice ?? product.price)}
      </span>
      {c ? (
        <span className="price-was">
          <span className="visually-hidden">{sw ? "Bei ya kawaida " : "Normal price "}</span>
          {formatKes(c.referencePrice)}
        </span>
      ) : null}
    </span>
  );
}
