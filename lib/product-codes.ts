import { hasBrand } from "@/lib/erp/from-erp";
import type { Product } from "@/lib/erp/types";

/**
 * The maker's own codes for a product, for Google and other shopping engines. Only codes that are really the
 * maker's: a vendor's price list also carries its own ("HP65WTYPECADA"), and a made-up part number is worse
 * than none. Renewed laptops have neither.
 */
const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** A barcode whose check digit is right (GTIN-8, 12, 13 or 14). */
export function validGtin(raw: string): string | undefined {
  const d = raw.replace(/[\s-]/g, "");
  if (!/^(\d{8}|\d{12,14})$/.test(d)) return undefined;
  const sum = [...d.slice(0, -1)].reverse().reduce((n, c, i) => n + Number(c) * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === Number(d.at(-1)) ? d : undefined;
}

/** How each maker writes its part numbers; anything else must be printed in the product's name to count. */
const MAKER: Record<string, RegExp> = {
  hp: /^(?=.*\d)(?=.*[A-Z])[A-Z0-9]{6,7}$/,
  lenovo: /^\d{2}[A-Z0-9]{8}$/,
  logitech: /^9\d{8}$/,
  epson: /^C1[0-9]T?[A-Z0-9]{4,8}$/,
  kingston: /^K[FV][A-Z0-9]{6,}$/,
  lexar: /^L[DN][A-Z0-9]{8,}$/,
  crucial: /^C[BT][A-Z0-9]{5,}$/,
  sandisk: /^SD[A-Z0-9]{8,}$/,
};

export function makerCodes(p: Product): { brand?: string; gtin?: string; mpn?: string } {
  const branded = hasBrand(p);
  const spec = (label: string) => p.specs.find((s) => s.label.toLowerCase() === label)?.value ?? "";
  const gtin = validGtin(spec("barcode"));
  const code = spec("part number").split("#")[0]!.trim();
  const c = clean(code);
  // A short code can turn up inside another word, so it has to stand alone in the name.
  const words = p.name.split(/[\s,()/]+/).filter(Boolean);
  const named = c.length >= 4 && /\d/.test(c) && words.some((w, i) => clean(w) === c || clean(w + (words[i + 1] ?? "")) === c);
  const real = branded && c.length >= 4 && (named || Boolean(MAKER[p.brand.toLowerCase()]?.test(c)));
  const logi = real && /^9\d{8}$/.test(c) ? `${c.slice(0, 3)}-${c.slice(3)}` : code;
  return { ...(branded ? { brand: p.brand } : {}), ...(gtin ? { gtin } : {}), ...(real ? { mpn: logi } : {}) };
}
