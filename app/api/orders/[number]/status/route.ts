import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { maskReceipt, refreshPayment } from "@/lib/orders";

/** Polled by the payment screen. Applies the ERP's answer before replying. */
export async function GET(_req: Request, ctx: RouteContext<"/api/orders/[number]/status">) {
  const { number } = await ctx.params;
  const session = await getSession();
  if (!session) return Response.json({ error: "signed out" }, { status: 401 });
  const find = () => db.order.findFirst({ where: { number, customerId: session.customerId }, include: { payments: { orderBy: { createdAt: "desc" } } } });
  const order = await find();
  if (!order) return Response.json({ error: "not found" }, { status: 404 });
  if (order.state === "AWAITING_PAYMENT") await refreshPayment(order);
  const fresh = (await find())!;
  const pay = fresh.payments[0];
  return Response.json(
    {
      state: fresh.state,
      payment: pay ? { status: pay.status, receipt: pay.mpesaReceipt ? maskReceipt(pay.mpesaReceipt) : null, resends: pay.resendCount } : null,
      holdExpiresAt: fresh.holdExpiresAt?.toISOString() ?? null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
