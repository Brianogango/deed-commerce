import { orderAccess } from "@/lib/guest-checkout";
import { db } from "@/lib/db";
import { paymentView, refreshPayment } from "@/lib/orders";

/** Polled by the payment screen. Applies the ERP's answer before replying. */
export async function GET(_req: Request, ctx: RouteContext<"/api/orders/[number]/status">) {
  const { number } = await ctx.params;
  const access = await orderAccess(number);
  if (!access) return Response.json({ error: "signed out" }, { status: 401 });
  const find = () => db.order.findFirst({ where: { number, customerId: access.customerId }, include: { payments: { orderBy: { createdAt: "desc" } } } });
  const order = await find();
  if (!order) return Response.json({ error: "not found" }, { status: 404 });
  if (order.state === "AWAITING_PAYMENT") await refreshPayment(order);
  const fresh = (await find())!;
  const pay = fresh.payments[0];
  return Response.json(
    {
      state: fresh.state,
      payment: paymentView(pay),
      holdExpiresAt: fresh.holdExpiresAt?.toISOString() ?? null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
