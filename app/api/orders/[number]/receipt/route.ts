import { maskPhone } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { getLocations } from "@/lib/erp/client";
import { orderAccess } from "@/lib/guest-checkout";
import { receiptPdf } from "@/lib/receipt-pdf";
import { getOrderReceiptPdf } from "@/lib/erp/commerce";

const PAID = ["PAID", "PAID_NEEDS_RESOLUTION", "PREPARING", "READY_TO_COLLECT", "OUT_FOR_DELIVERY", "COLLECTED", "DELIVERED", "COMPLETED"];

/**
 * "Download receipt" on the success screen and the order page: the payment
 * receipt as a PDF, for the account that owns the order or the guest who placed
 * it (this browser, or the order link's key). Only once the payment is booked.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/orders/[number]/receipt">) {
  const { number } = await ctx.params;
  const access = await orderAccess(number, new URL(req.url).searchParams.get("k"));
  if (!access) return new Response("Sign in to download this receipt.", { status: 401 });
  const order = await db.order.findFirst({
    where: { number, customerId: access.customerId },
    include: { items: { orderBy: { id: "asc" } }, payments: { where: { status: "BOOKED" }, orderBy: { createdAt: "desc" }, take: 1 } },
  });
  if (!order) return new Response("Order not found.", { status: 404 });
  if (!PAID.includes(order.state)) return new Response("The receipt is ready once the payment is confirmed.", { status: 409 });
  // The ERP's receipt, on the same letterhead as Deed's invoices; the plain one
  // below only when the ERP can't give it (a test site with no ERP, or it's down).
  // erpSaleOrderId holds the ERP's order id (the one POST /orders returned).
  if (order.erpSaleOrderId) {
    const erp = await getOrderReceiptPdf(order.erpSaleOrderId);
    if (erp) {
      return new Response(erp.body, {
        headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="Deed-receipt-${order.number}.pdf"`, "Cache-Control": "private, no-store" },
      });
    }
  }
  const pay = order.payments[0];
  const loc = order.collectionPointId ? (await getLocations().catch(() => [])).find((l) => l.id === order.collectionPointId) : undefined;
  const pdf = receiptPdf({
    number: order.number,
    paidAt: order.paidAt,
    customer: order.contactName,
    phoneMasked: maskPhone(order.contactPhone),
    company: order.companyName,
    kraPin: order.kraPin,
    payment: pay?.method === "CARD" ? (pay.cardSummary ?? "Card") : pay?.mpesaReceipt ? `M-Pesa ${pay.mpesaReceipt}` : "M-Pesa",
    fulfilment: order.fulfilment === "DELIVERY" ? "Delivery to your address" : (loc?.name ?? "Collection point"),
    items: order.items.map((i) => ({ name: i.serialMasked ? `${i.name} (S/N ${i.serialMasked})` : i.name, quantity: i.quantity, lineTotal: i.lineTotal })),
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    discount: order.discount,
    vatAmount: order.vatAmount,
    total: order.total,
    invoiceNumber: order.invoiceNumber,
  });
  return new Response(pdf.buffer as ArrayBuffer, {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="Deed-receipt-${order.number}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
