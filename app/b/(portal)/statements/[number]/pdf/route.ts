import { getBizSession, secondFactorDone } from "@/lib/business/session";
import { getInvoicePdf } from "@/lib/erp/business";

/**
 * Statements → Download: the tax invoice PDF, fetched from the ERP for this
 * organisation only (the ERP refuses an invoice that isn't the company's).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ number: string }> }) {
  const s = await getBizSession();
  if (!s) return new Response("Sign in to Deed Business first.", { status: 401 });
  // Half signed in (password, but not yet the authenticator code): not yet.
  if (!secondFactorDone(s)) return new Response("Enter your authenticator code first.", { status: 401 });
  const id = s.user.organisation.erpCompanyId;
  const number = decodeURIComponent((await params).number).slice(0, 40);
  if (!id || !number) return new Response("Unknown invoice.", { status: 404 });
  try {
    const pdf = await getInvoicePdf(id, number);
    if (!pdf) return new Response("This invoice can't be downloaded here yet. It was emailed to your organisation's document address.", { status: 404 });
    return new Response(pdf.body, {
      headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${pdf.filename}"`, "Cache-Control": "private, no-store" },
    });
  } catch (e) {
    console.error("[business] invoice PDF failed", number, e);
    return new Response("We couldn't reach Deed's system just now. Try again in a minute.", { status: 503 });
  }
}
