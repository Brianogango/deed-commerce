import "server-only";

/**
 * The payment receipt the customer downloads from the success screen: a one-page
 * A4 PDF written directly (standard Helvetica, no font files, no PDF library).
 * It records the payment Deed booked. It is not the tax invoice: the eTIMS
 * invoice comes from the ERP once KRA has issued it, and the receipt says so.
 */

export interface ReceiptData {
  number: string;
  paidAt: Date | null;
  customer: string;
  phoneMasked: string;
  company?: string | null;
  kraPin?: string | null;
  payment: string;
  fulfilment: string;
  items: { name: string; quantity: number; lineTotal: number }[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  /** VAT 16% on the items, when the customer asked for it at checkout. */
  vatAmount?: number;
  total: number;
  invoiceNumber?: string | null;
}

const W = 595;
const H = 842;
const M = 48;
const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });
const kes = (n: number) => `KES ${KES.format(n)}`;

// WinAnsi for the few characters outside ASCII that product names and our text use.
const WIN: Record<string, number> = { "—": 0x97, "–": 0x96, "•": 0x95, "×": 0xd7, "’": 0x92, "‘": 0x91, "“": 0x93, "”": 0x94, "é": 0xe9, "″": 0x22, "·": 0xb7 };
function encode(s: string): string {
  let out = "";
  for (const ch of s) {
    const code = ch.charCodeAt(0);
    const b = code < 128 ? code : (WIN[ch] ?? (code < 256 ? code : 0x3f));
    const c = String.fromCharCode(b);
    out += c === "(" || c === ")" || c === "\\" ? `\\${c}` : b < 32 || b > 126 ? `\\${b.toString(8).padStart(3, "0")}` : c;
  }
  return out;
}

// Helvetica widths (per 1000) for right-aligning amounts and wrapping names; others ≈ 556.
const NARROW: Record<string, number> = { " ": 278, ",": 278, ".": 278, i: 222, l: 222, j: 222, I: 278, f: 278, t: 278, r: 333, "-": 333, "(": 333, ")": 333, '"': 355, "'": 191 };
const WIDE: Record<string, number> = { K: 667, E: 667, S: 667, m: 833, w: 722, M: 833, W: 944, D: 722, G: 778, O: 778, Q: 778, C: 722, H: 722, N: 722, U: 722, R: 722, A: 667, B: 667, P: 667, V: 667, X: 667, Y: 667, T: 611, Z: 611, F: 611, L: 556 };
const width = (s: string, size: number, bold = false) => ([...s].reduce((n, c) => n + (NARROW[c] ?? WIDE[c] ?? 556), 0) * size * (bold ? 1.05 : 1)) / 1000;

function wrap(s: string, size: number, max: number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const word of s.split(/\s+/)) {
    const next = cur ? `${cur} ${word}` : word;
    if (width(next, size) > max && cur) {
      lines.push(cur);
      cur = word;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines.length > 2 ? [lines[0]!, `${lines[1]!.slice(0, 60)}…`] : lines;
}

export function receiptPdf(r: ReceiptData): Uint8Array {
  const ops: string[] = [];
  const text = (s: string, x: number, y: number, size = 10, bold = false, rgb = "0.09 0.07 0.23") => ops.push(`BT ${rgb} rg /${bold ? "F2" : "F1"} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${encode(s)}) Tj ET`);
  const right = (s: string, xr: number, y: number, size = 10, bold = false, rgb?: string) => text(s, xr - width(s, size, bold), y, size, bold, rgb);
  const line = (y: number, gray = "0.89 0.91 0.94") => ops.push(`${gray} RG 0.8 w ${M} ${y} m ${W - M} ${y} l S`);

  // Header band in Deed navy.
  ops.push(`0.125 0.086 0.302 rg 0 ${H - 120} ${W} 120 re f`);
  text("deed", M, H - 64, 30, true, "1 1 1");
  text("Deed Technologies Ltd · Nairobi", M, H - 86, 10, false, "0.75 0.9 1");
  right("PAYMENT RECEIPT", W - M, H - 58, 12, true, "0 0.68 0.94");
  right(r.number, W - M, H - 78, 16, true, "1 1 1");

  let y = H - 160;
  const pair = (label: string, value: string, x: number, yy: number) => {
    text(label, x, yy, 8.5, false, "0.4 0.39 0.5");
    text(value, x, yy - 14, 10.5, true);
  };
  const paid = r.paidAt ? r.paidAt.toLocaleString("en-KE", { timeZone: "Africa/Nairobi", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
  pair("Paid", paid, M, y);
  pair("Payment", r.payment, M + 180, y);
  pair("Status", "Paid in full", M + 360, y);
  y -= 46;
  pair("Customer", r.customer, M, y);
  pair("Phone", r.phoneMasked, M + 180, y);
  pair(r.fulfilment.startsWith("Delivery") ? "Delivery" : "Collection", r.fulfilment.slice(0, 40), M + 360, y);
  if (r.company) {
    y -= 46;
    pair("Company", r.company.slice(0, 40), M, y);
    if (r.kraPin) pair("KRA PIN", r.kraPin, M + 180, y);
  }

  // Items.
  y -= 44;
  text("ITEM", M, y, 8.5, true, "0.4 0.39 0.5");
  right("QTY", W - M - 110, y, 8.5, true, "0.4 0.39 0.5");
  right("AMOUNT", W - M, y, 8.5, true, "0.4 0.39 0.5");
  y -= 8;
  line(y);
  const shown = r.items.slice(0, 24);
  for (const i of shown) {
    y -= 18;
    const rows = wrap(i.name, 10, W - 2 * M - 170);
    rows.forEach((row, n) => text(row, M, y - n * 13, 10, n === 0));
    right(String(i.quantity), W - M - 110, y, 10);
    right(kes(i.lineTotal), W - M, y, 10, true);
    y -= (rows.length - 1) * 13 + 8;
    line(y);
  }
  if (r.items.length > shown.length) {
    y -= 18;
    text(`and ${r.items.length - shown.length} more item(s), listed on your order page`, M, y, 9, false, "0.4 0.39 0.5");
  }

  // Totals.
  y -= 26;
  const total = (label: string, value: string, bold = false, size = 10) => {
    text(label, W - M - 230, y, size, bold);
    right(value, W - M, y, size, bold);
    y -= size + 9;
  };
  total("Items", kes(r.subtotal));
  if (r.discount) total("Savings (included)", kes(r.discount));
  if (r.vatAmount) total("VAT 16%", kes(r.vatAmount));
  if (r.deliveryFee) total("Delivery", kes(r.deliveryFee));
  y -= 4;
  ops.push(`0.125 0.086 0.302 RG 1.2 w ${W - M - 230} ${y + 12} m ${W - M} ${y + 12} l S`);
  y -= 6;
  total("Total paid", kes(r.total), true, 14);

  // Footer.
  y = 120;
  line(y + 20);
  text(r.invoiceNumber ? `eTIMS tax invoice: ${r.invoiceNumber}` : "Your eTIMS tax invoice follows by SMS once KRA has issued it.", M, y, 9.5, true);
  text("This receipt confirms the payment Deed booked for this order. It is not a tax invoice.", M, y - 15, 9, false, "0.4 0.39 0.5");
  text("Questions? Reply to the order SMS, or visit deed.co.ke/help.", M, y - 29, 9, false, "0.4 0.39 0.5");
  text("Deed Technologies Ltd · Nairobi, Kenya", M, 48, 8.5, false, "0.4 0.39 0.5");

  const content = ops.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}\nendstream`,
    `<< /Title (${encode(`Deed payment receipt ${r.number}`)}) /Producer (Deed Commerce) >>`,
  ];
  let pdf = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const offsets: number[] = [];
  objects.forEach((o, n) => {
    offsets.push(Buffer.byteLength(pdf, "latin1"));
    pdf += `${n + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, "latin1");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(pdf, "latin1"));
}
