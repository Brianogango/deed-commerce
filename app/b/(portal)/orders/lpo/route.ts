import { revalidatePath } from "next/cache";

import { LPO_MAX_BYTES, checkLpoFile, cleanLpoNumber } from "@/lib/business/lpo-file";
import { can } from "@/lib/business/roles";
import { getBizSession, secondFactorDone } from "@/lib/business/session";
import { db } from "@/lib/db";
import { LpoRefusedError, NotServedError, attachLpoFile, getLpoFile } from "@/lib/erp/business";
import { ErpCommerceError } from "@/lib/erp/commerce";

/**
 * Orders → Attach LPO: the signed LPO as a file (A4.5).
 *
 * POST (multipart: order, lpo, signed, file) checks the file here, then the ERP
 * checks it again and keeps it with the order. GET ?order= hands the company's
 * own copy back as a download. What protects this route:
 *  - a signed-in Deed Business user of the organisation (and past the second
 *    factor, for roles that need one); the ERP refuses an order that isn't theirs;
 *  - the request must come from this site (no cross-site form can post a file);
 *  - only a plain PDF, JPEG or PNG up to 5 MB, by its bytes, with nothing that
 *    runs inside it (lib/business/lpo-file.ts);
 *  - the uploaded file name is never used: Deed names the stored copy;
 *  - a limit on attempts, so the route can't be used to hammer the ERP;
 *  - the copy only ever comes back as a download, never shown inline.
 */

const NO_STORE = { "Cache-Control": "private, no-store" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: NO_STORE });

/** Attempts per signed-in user in ten minutes. In memory: enough to stop a loop, reset on restart. */
const ATTEMPTS = 12;
const WINDOW_MS = 10 * 60_000;
const g = globalThis as unknown as { __deedLpoAttempts?: Map<string, number[]> };
function tooMany(userId: string): boolean {
  const all = (g.__deedLpoAttempts ??= new Map<string, number[]>());
  const now = Date.now();
  const mine = (all.get(userId) ?? []).filter((t) => now - t < WINDOW_MS);
  mine.push(now);
  all.set(userId, mine);
  if (all.size > 5000) for (const [k, v] of all) if (!v.some((t) => now - t < WINDOW_MS)) all.delete(k);
  return mine.length > ATTEMPTS;
}

/** A browser says where a request came from: accept only this site's own pages. */
function sameSite(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite) return fetchSite === "same-origin";
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const s = await getBizSession();
  if (!s) return json({ error: "Sign in to Deed Business first." }, 401);
  if (!sameSite(request)) return json({ error: "Upload the LPO from the Orders page." }, 403);
  if (!can(s.user.roles, "request") || !secondFactorDone(s)) return json({ error: "Sign in again with your authenticator code to attach an LPO." }, 403);
  const id = s.user.organisation.erpCompanyId;
  if (!id || s.user.organisation.status !== "active") return json({ error: "Your organisation isn't approved yet." }, 403);
  if (tooMany(s.user.id)) return json({ error: "Too many uploads just now. Wait a few minutes and try again." }, 429);
  // Refuse an oversized request before reading it into memory.
  if (Number(request.headers.get("content-length") || 0) > LPO_MAX_BYTES + 64 * 1024) return json({ error: "The LPO must be 5 MB or smaller. Scan it at a lower quality or as fewer pages." }, 413);

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const orderNumber = String(form?.get("order") ?? "").trim().slice(0, 40);
  const lpo = cleanLpoNumber(form?.get("lpo"));
  if (!orderNumber) return json({ error: "Unknown order." }, 404);
  if (!lpo) return json({ error: "Enter the LPO number: letters, digits and - / . only." }, 422);
  if (!(file instanceof File)) return json({ error: "Choose the signed LPO to upload." }, 422);
  if (form?.get("signed") !== "on") return json({ error: "Confirm the LPO is signed by someone authorised to order for your organisation." }, 422);
  if (file.size > LPO_MAX_BYTES) return json({ error: "The LPO must be 5 MB or smaller. Scan it at a lower quality or as fewer pages." }, 413);
  const bytes = Buffer.from(await file.arrayBuffer());
  const check = checkLpoFile({ type: file.type, bytes });
  if (!check.ok) {
    console.warn(`[business] LPO upload refused org=${s.user.organisationId} user=${s.user.id} size=${bytes.length} reason=${check.error}`);
    return json({ error: check.error }, check.status);
  }
  try {
    // The type sent on is the one the bytes proved, and the browser's file name is only a note for Deed's log.
    const saved = await attachLpoFile(id, orderNumber, { lpo, by: s.user.name, file: { type: check.contentType, name: file.name.replace(/[^\w.\- ]+/g, "_").slice(0, 80), bytes } });
    await db.purchaseRequest.updateMany({ where: { organisationId: s.user.organisationId, orderNumber }, data: { lpoNumber: lpo } });
    revalidatePath("/b/orders");
    return json({ ok: `${lpo} attached to ${orderNumber}, with the signed copy.`, file: saved }, 201);
  } catch (e) {
    if (e instanceof LpoRefusedError) return json({ error: e.message }, 422);
    if (e instanceof NotServedError) return json({ error: "That order isn't on Deed's system under your organisation. Refresh the page and try again." }, 404);
    if (e instanceof ErpCommerceError) {
      console.error("[business] LPO upload failed", orderNumber, e);
      return json({ error: "We couldn't reach Deed's system just now. Nothing was attached; try again in a minute." }, 503);
    }
    throw e;
  }
}

export async function GET(request: Request) {
  const s = await getBizSession();
  if (!s) return new Response("Sign in to Deed Business first.", { status: 401 });
  const id = s.user.organisation.erpCompanyId;
  const orderNumber = (new URL(request.url).searchParams.get("order") ?? "").trim().slice(0, 40);
  if (!id || !orderNumber) return new Response("Unknown order.", { status: 404 });
  try {
    // The ERP only gives a company its own order's LPO.
    const f = await getLpoFile(id, orderNumber);
    if (!f) return new Response("This order has no signed LPO attached.", { status: 404 });
    return new Response(f.body, {
      headers: {
        "Content-Type": f.contentType,
        // Always saved, never opened inside the site, and never treated as anything but what it is.
        "Content-Disposition": `attachment; filename="${f.filename}"`,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        ...NO_STORE,
      },
    });
  } catch (e) {
    console.error("[business] LPO download failed", orderNumber, e);
    return new Response("We couldn't reach Deed's system just now. Try again in a minute.", { status: 503 });
  }
}
