/**
 * Kenyan mobile numbers. Phone fields accept 07…, 01…, 7…, 254… and +254… (§14.4).
 * Returns E.164 (+2547XXXXXXXX) or null when the number isn't a valid mobile number.
 */
export function normaliseKenyanPhone(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, "");
  let national: string | undefined;
  if (/^\+254\d{9}$/.test(digits)) national = digits.slice(4);
  else if (/^254\d{9}$/.test(digits)) national = digits.slice(3);
  else if (/^0\d{9}$/.test(digits)) national = digits.slice(1);
  else if (/^\d{9}$/.test(digits)) national = digits;
  if (!national || !/^[17]\d{8}$/.test(national)) return null;
  return `+254${national}`;
}

/** An E.164 Kenyan number as people write it locally: +254712345678 → 0712345678. */
export function nationalPhone(e164: string): string {
  return `0${e164.replace(/^\+254/, "")}`;
}
