import { assistantMode } from "@/lib/ai/assistant";
import { getMenu, getProducts } from "@/lib/erp/client";
import { getImageProps } from "@/lib/image";
import { suggest } from "@/lib/search";
import { displayImages } from "@/lib/standin";

/**
 * Suggestions while typing in the header search (A1.6): matching departments and categories, and the
 * top products for the words so far. Public catalogue data only; cached briefly per query.
 */
export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 80);
  const [products, menu] = await Promise.all([getProducts(), getMenu()]);
  const s = suggest(products, menu.departments, q);
  const byId = new Map(products.map((p) => [p.id, p]));
  const data = {
    ...s,
    /** Whether AI search is on, so the panel can offer "Ask Deed AI" for plain-words searches. */
    ai: assistantMode() !== "off",
    products: s.products.map((x) => {
      const p = byId.get(x.id);
      const img = p ? displayImages(p)[0] : undefined;
      if (!img) return { ...x, image: undefined };
      const { props } = getImageProps({ src: img.url, alt: "", width: img.width, height: img.height, sizes: "48px", unoptimized: img.url.endsWith(".svg") });
      return { ...x, image: props.src };
    }),
  };
  return Response.json(data, { headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });
}
