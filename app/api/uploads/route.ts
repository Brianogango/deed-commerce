import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";

/**
 * Photo uploads for trade-ins and returns (§13). The browser resizes photos
 * before upload; this accepts JPEG, PNG or WebP up to 1.5 MB and keeps them
 * private to the customer (and staff through the ERP references).
 */
const MAX_BYTES = 1.5 * 1024 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const PER_DAY = 40;

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return Response.json({ error: "Sign in to add photos." }, { status: 401 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const purpose = String(form?.get("purpose") ?? "");
  if (!(file instanceof File)) return Response.json({ error: "No photo received." }, { status: 400 });
  if (!TYPES.has(file.type)) return Response.json({ error: "Photos must be JPEG, PNG or WebP." }, { status: 415 });
  if (file.size > MAX_BYTES) return Response.json({ error: "That photo is too large." }, { status: 413 });
  if (!["trade_in", "return"].includes(purpose)) return Response.json({ error: "Unknown purpose." }, { status: 400 });
  const today = await db.upload.count({ where: { customerId: session.customerId, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
  if (today >= PER_DAY) return Response.json({ error: "Too many photos today." }, { status: 429 });
  const bytes = Buffer.from(await file.arrayBuffer());
  // Check the file really is an image of the declared type (magic numbers).
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
  const isWebp = bytes.subarray(8, 12).toString() === "WEBP";
  if (!(isJpeg || isPng || isWebp)) return Response.json({ error: "That file isn't a photo." }, { status: 415 });
  const up = await db.upload.create({ data: { customerId: session.customerId, contentType: file.type, bytes, size: bytes.length, purpose } });
  return Response.json({ id: up.id });
}
