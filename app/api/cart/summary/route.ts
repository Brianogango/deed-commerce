import { getImageProps } from "@/lib/image";
import { cartVat } from "@/lib/business/vat";
import { loadCart } from "@/lib/cart";
import { displayImages } from "@/lib/standin";

/**
 * What the "Added to your cart" panel shows: the items just added (by product id, else the newest
 * line), the cart's item count and total. Read from the customer's own cart only.
 */
export async function GET(request: Request) {
  const ids = (new URL(request.url).searchParams.get("ids") ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 8);
  const cart = await loadCart();
  const live = cart.lines.filter((l) => l.available);
  const picked = ids.length ? live.filter((l) => ids.includes(l.product.id)) : live.slice(-1);
  const items = picked.map((l) => {
    const img = displayImages(l.product)[0];
    return {
      id: l.product.id,
      name: l.product.unit ? `${l.product.name.split(" — ")[0]} · Grade ${l.product.unit.passport.grade}` : l.product.name,
      detail: l.product.unit ? (l.product.name.split(" — ")[1] ?? "") : l.quantity > 1 ? `× ${l.quantity}` : "",
      href: l.href,
      price: l.lineTotal,
      image: img ? getImageProps({ src: img.url, alt: "", width: 64, height: 52, unoptimized: img.url.endsWith(".svg") }).props.src : null,
    };
  });
  return Response.json({ items, count: cart.itemCount, total: cart.total, withVat: cart.total + cartVat(live) }, { headers: { "Cache-Control": "private, no-store" } });
}
