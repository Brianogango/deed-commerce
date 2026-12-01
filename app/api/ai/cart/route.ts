import { sameOrigin } from "@/lib/ai/limits";
import { addToCart } from "@/lib/cart";
import { actionLang, translateMessage } from "@/lib/i18n/messages";

/**
 * "Add to cart" from the assistant (A1.7): the same cart as the rest of the
 * site. A plain request rather than a server action keeps the chat's script
 * small (§17 speed budget).
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return Response.json({ status: "error" }, { status: 403 });
  const body = (await req.json().catch(() => null)) as { productId?: unknown } | null;
  const r = await addToCart({ productId: typeof body?.productId === "string" ? body.productId.slice(0, 80) : "" });
  return Response.json(r.ok ? { status: "added", count: r.count } : { status: "error", message: translateMessage(r.message, await actionLang()) }, { headers: { "Cache-Control": "private, no-store" } });
}
