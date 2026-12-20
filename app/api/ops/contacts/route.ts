import { timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { syncErpContact } from "@/lib/erp-contact";

function authorised(req: Request) {
  const key = process.env.CONTACT_OPS_SECRET;
  if (!key || key.length < 32) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + key);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const headers = { "Cache-Control": "private, no-store" };

export async function GET(req: Request) {
  if (!authorised(req)) return new Response(null, { status: 401 });
  const [counts, queue, lastSync, history] = await Promise.all([
    db.customer.groupBy({ by: ["erpSyncState"], _count: true }),
    db.customer.findMany({
      where: { erpSyncState: { in: ["failed", "pending", "review"] }, firstName: { not: null },
        OR: [{ phone: { not: null } }, { emailVerifiedAt: { not: null } }] },
      orderBy: [{ erpSyncState: "asc" }, { erpSyncAt: "asc" }], take: 100,
      select: { id: true, erpSyncState: true, erpSyncAt: true, erpEvents: { orderBy: { at: "desc" }, take: 1, select: { outcome: true } } },
    }),
    db.erpContactEvent.findFirst({ where: { outcome: "synced" }, orderBy: { at: "desc" }, select: { at: true } }),
    db.erpContactEvent.findMany({ orderBy: { at: "desc" }, take: 30, select: { customerId: true, at: true, outcome: true } }),
  ]);
  return Response.json({ counts, queue, lastSync, history }, { headers });
}

export async function POST(req: Request) {
  if (!authorised(req)) return new Response(null, { status: 401 });
  const id = (await req.json().catch(() => null))?.id;
  if (typeof id !== "string" || !id || id.length > 100) return new Response(null, { status: 400 });
  const customer = await db.customer.findUnique({ where: { id }, select: { erpSyncState: true } });
  if (!customer || !["pending", "failed"].includes(customer.erpSyncState)) return new Response(null, { status: 409 });
  return Response.json({ synced: await syncErpContact(id) }, { headers });
}
