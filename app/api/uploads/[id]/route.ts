import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { verifyUploadSignature } from "@/lib/uploads";

/** Serves a photo to its owner, or to ERP staff holding a signed link. */
export async function GET(req: Request, ctx: RouteContext<"/api/uploads/[id]">) {
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const signed = verifyUploadSignature(id, url.searchParams.get("exp"), url.searchParams.get("sig"));
  const session = signed ? null : await getSession();
  if (!signed && !session) return new Response("Not found", { status: 404 });
  const up = await db.upload.findFirst({ where: signed ? { id } : { id, customerId: session!.customerId } });
  if (!up) return new Response("Not found", { status: 404 });
  // Documents (PDF) download rather than open in the page; nothing uploaded may run as part of the site.
  const pdf = up.contentType === "application/pdf";
  return new Response(new Uint8Array(up.bytes), {
    headers: {
      "Content-Type": up.contentType,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      ...(pdf ? { "Content-Disposition": `attachment; filename="document-${up.id}.pdf"` } : {}),
    },
  });
}
