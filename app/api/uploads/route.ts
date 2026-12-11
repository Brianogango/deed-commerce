import { actionLang, translateMessage } from "@/lib/i18n/messages";
import { getSession } from "@/lib/auth/session";
import { db } from "@/lib/db";

/**
 * Photo uploads for trade-ins and returns (§13), and an agent applicant's shop
 * photo and KYC documents (A5.1). The browser resizes photos before upload;
 * this accepts JPEG, PNG or WebP up to 1.5 MB (KYC documents may also be a PDF
 * up to 3 MB) and keeps them private to the customer, and to ERP staff through
 * signed links.
 */
const MAX_BYTES = 1.5 * 1024 * 1024;
const MAX_PDF_BYTES = 3 * 1024 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const PURPOSES = ["trade_in", "return", "agent_shop", "agent_kyc"];
const PER_DAY = 40;
const MIN_DOC_BYTES = 12 * 1024;

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return Response.json({ error: translateMessage("Sign in to add photos.", await actionLang()) }, { status: 401 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const purpose = String(form?.get("purpose") ?? "");
  if (!(file instanceof File)) return Response.json({ error: translateMessage("No photo received.", await actionLang()) }, { status: 400 });
  if (!PURPOSES.includes(purpose)) return Response.json({ error: translateMessage("Unknown purpose.", await actionLang()) }, { status: 400 });
  const pdfAllowed = purpose === "agent_kyc" && file.type === "application/pdf";
  if (!TYPES.has(file.type) && !pdfAllowed) return Response.json({ error: translateMessage(purpose === "agent_kyc" ? "Documents must be a photo (JPEG, PNG or WebP) or a PDF." : "Photos must be JPEG, PNG or WebP.", await actionLang()) }, { status: 415 });
  if (file.size > (pdfAllowed ? MAX_PDF_BYTES : MAX_BYTES)) return Response.json({ error: translateMessage("That photo is too large.", await actionLang()) }, { status: 413 });
  const today = await db.upload.count({ where: { customerId: session.customerId, createdAt: { gte: new Date(Date.now() - 86_400_000) } } });
  if (today >= PER_DAY) return Response.json({ error: translateMessage("Too many photos today.", await actionLang()) }, { status: 429 });
  const bytes = Buffer.from(await file.arrayBuffer());
  // Check the file really is an image of the declared type (magic numbers).
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
  const isWebp = bytes.subarray(8, 12).toString() === "WEBP";
  const isPdf = pdfAllowed && bytes.subarray(0, 5).toString() === "%PDF-";
  if (!(isJpeg || isPng || isWebp || isPdf)) return Response.json({ error: translateMessage("That file isn't a photo.", await actionLang()) }, { status: 415 });
  // A shopfront or ID photo this small can't be read by the reviewer (a thumbnail or a blank picture).
  if ((purpose === "agent_kyc" || purpose === "agent_shop") && bytes.length < MIN_DOC_BYTES) return Response.json({ error: translateMessage("That file is too small to read. Take a clearer, closer photo.", await actionLang()) }, { status: 422 });
  const up = await db.upload.create({ data: { customerId: session.customerId, contentType: file.type, bytes, size: bytes.length, purpose } });
  return Response.json({ id: up.id });
}
