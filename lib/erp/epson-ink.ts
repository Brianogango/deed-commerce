/** An explicit Epson cartridge name and printed code, never a compatibility reference alone. */
export function epsonInkCode(name: string): string | undefined {
  if (!/^(?:ink(?: cart(?:ridge)?| bottle)?|ribbon(?: cart(?:ridge)?)?|toner)\s+epson\b/i.test(name.trim())) return;
  if (/\b(?:compatible|replacement|generic|refilled|alternative|remanufactured)\b/i.test(name)) return;
  return name.match(/\bC13T[A-Z0-9]{5,8}\b/i)?.[0].toUpperCase();
}
