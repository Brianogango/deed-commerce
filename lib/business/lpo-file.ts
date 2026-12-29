/**
 * Deed Business: the signed LPO a company uploads against its order.
 *
 * The same checks the ERP runs (its lib/commerce/lpo-upload.ts): the store is
 * the first thing an uploaded file meets, so it refuses a bad one before it is
 * sent anywhere, and the ERP checks again before keeping it. Nothing about the
 * file is trusted: not its name, not the type the browser declared, not its
 * contents. Accepted: a plain PDF, JPEG or PNG of a sensible size whose bytes
 * are what they claim to be and carry nothing that runs.
 *
 * Pure functions, tested in tests/lpo-file.test.ts. Keep in step with the ERP's copy.
 */

/** A scan or photo of a signed LPO is small. 5 MB leaves room for a multi-page scan. */
export const LPO_MAX_BYTES = 5 * 1024 * 1024
/** Smaller than this can't be a readable page (a blank or broken file). */
export const LPO_MIN_BYTES = 200
/** How many signed copies one order keeps (a corrected LPO replaces nothing, so the trail stays). */
export const LPO_MAX_PER_ORDER = 5

export type LpoKind = 'pdf' | 'jpg' | 'png'

const DECLARED: Record<string, LpoKind> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
}

export const LPO_CONTENT_TYPE: Record<LpoKind, string> = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png' }

export type LpoCheck =
  | { ok: true; kind: LpoKind; contentType: string }
  | { ok: false; status: 413 | 415 | 422; error: string }

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** What the bytes really are, by their signature. Never by the name or the declared type. */
export function detectLpoKind(bytes: Uint8Array): LpoKind | null {
  if (bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d) return 'pdf'
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg'
  if (bytes.length >= 8 && PNG_SIGNATURE.every((b, i) => bytes[i] === b)) return 'png'
  return null
}

/** Latin-1 text of the bytes, lower-cased: every byte stays one character, so nothing is lost to decoding. */
function asText(bytes: Uint8Array): string {
  let out = ''
  const step = 32_768
  for (let i = 0; i < bytes.length; i += step) out += String.fromCharCode(...bytes.subarray(i, i + step))
  return out.toLowerCase()
}

/** PDF names can be written with #xx escapes (/J#61vaScript) to slip past a scan: undo them first. */
const unescapePdfNames = (text: string) => text.replace(/#([0-9a-f]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)).toLowerCase())

/** Markup or script hidden in a file that claims to be a document or a picture (a "polyglot"). */
const MARKUP = ['<script', '<?php', '<!doctype html', '<html', '<iframe', '<svg', 'javascript:']

/** PDF features that run code, start programs or carry other files. A signed LPO needs none of them. */
const PDF_ACTIVE = ['/javascript', '/js', '/launch', '/embeddedfile', '/richmedia', '/xfa', '/submitform', '/importdata', '/gotoe']

function hasPdfName(text: string, name: string): boolean {
  // A name ends at a delimiter, so /JS matches but /JSFoo does not.
  let at = text.indexOf(name)
  while (at !== -1) {
    const next = text[at + name.length]
    if (next === undefined || /[\s/<>\[\]()%]/.test(next)) return true
    at = text.indexOf(name, at + 1)
  }
  return false
}

/**
 * Is this file acceptable as a signed LPO?
 * `type` is what the sender declared; it must agree with what the bytes are.
 */
export function checkLpoFile(file: { type: string; bytes: Uint8Array }): LpoCheck {
  const size = file.bytes.length
  if (size === 0) return { ok: false, status: 422, error: 'That file is empty.' }
  if (size > LPO_MAX_BYTES) return { ok: false, status: 413, error: 'The LPO must be 5 MB or smaller. Scan it at a lower quality or as fewer pages.' }
  const declared = DECLARED[String(file.type || '').toLowerCase().trim()]
  if (!declared) return { ok: false, status: 415, error: 'Upload the signed LPO as a PDF, or a JPG or PNG photo of it.' }
  const kind = detectLpoKind(file.bytes)
  if (!kind) return { ok: false, status: 415, error: 'That file is not a PDF, JPG or PNG. Scan or photograph the signed LPO and upload that.' }
  if (kind !== declared) return { ok: false, status: 415, error: 'That file is not what its name says it is. Scan or photograph the signed LPO and upload that.' }
  if (size < LPO_MIN_BYTES) return { ok: false, status: 422, error: 'That file is too small to be a readable LPO.' }

  const text = asText(file.bytes)
  if (MARKUP.some(m => text.includes(m))) return { ok: false, status: 415, error: 'That file contains web code, so it was not accepted. Upload a plain scan or photo of the signed LPO.' }

  if (kind === 'pdf') {
    if (!text.includes('%%eof')) return { ok: false, status: 415, error: 'That PDF is incomplete or damaged. Save it again and upload it.' }
    const names = unescapePdfNames(text)
    if (hasPdfName(names, '/encrypt')) return { ok: false, status: 415, error: 'That PDF is password-protected. Upload a copy without a password.' }
    if (PDF_ACTIVE.some(n => hasPdfName(names, n))) return { ok: false, status: 415, error: 'That PDF has scripts, forms or files inside it, so it was not accepted. Print the LPO to PDF or scan it, and upload that.' }
  } else if (kind === 'png') {
    if (!text.includes('iend')) return { ok: false, status: 415, error: 'That picture is incomplete or damaged. Take the photo again and upload it.' }
  } else {
    // A JPEG ends with its end-of-image marker; allow a little padding some cameras add, not a second file.
    const tail = file.bytes.subarray(Math.max(0, size - 4096))
    let eoi = -1
    for (let i = tail.length - 2; i >= 0; i--) if (tail[i] === 0xff && tail[i + 1] === 0xd9) { eoi = i; break }
    if (eoi === -1) return { ok: false, status: 415, error: 'That picture is incomplete or damaged. Take the photo again and upload it.' }
  }
  return { ok: true, kind, contentType: LPO_CONTENT_TYPE[kind] }
}

/** The LPO number as Deed keeps it: letters, digits and - / . only, upper-cased, 3 to 40 characters. Null when it isn't one. */
export function cleanLpoNumber(raw: unknown): string | null {
  // A line break or other control character is never part of an LPO number.
  if (/[\u0000-\u001f\u007f]/.test(String(raw ?? ''))) return null
  const lpo = String(raw ?? '').trim().toUpperCase().replace(/ +/g, ' ')
  if (lpo.length < 3 || lpo.length > 40) return null
  return /^[A-Z0-9][A-Z0-9 /.\-_]*$/.test(lpo) ? lpo : null
}

/** The name the stored copy is given: made from the LPO number, never from the uploaded file's own name. */
export function lpoFileName(lpo: string, kind: LpoKind): string {
  const stem = lpo.replace(/[^A-Z0-9]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'LPO'
  return `LPO-${stem}.${kind}`
}

/** Who uploaded it, as shown to staff: plain text, one line, no markup. */
export function cleanUploader(raw: unknown): string {
  return String(raw ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Deed Business user'
}
