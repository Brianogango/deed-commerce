import { describe, expect, it } from 'vitest'
import { LPO_MAX_BYTES, checkLpoFile, cleanLpoNumber, cleanUploader, detectLpoKind, lpoFileName } from '@/lib/business/lpo-file'

/** A small, valid one-page PDF with no active content. */
function pdf(extra = ''): Buffer {
  const body = `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R ${extra}>>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>\nendobj\n${' '.repeat(200)}\ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n0\n%%EOF\n`
  return Buffer.from(body, 'latin1')
}
const jpg = (middle: Buffer = Buffer.alloc(400, 0x11), tail: Buffer = Buffer.alloc(0)) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), middle, Buffer.from([0xff, 0xd9]), tail])
const png = (middle: Buffer = Buffer.alloc(400, 0x22)) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), middle, Buffer.from('IEND'), Buffer.from([0xae, 0x42, 0x60, 0x82])])
const check = (type: string, bytes: Buffer) => checkLpoFile({ type, bytes })

describe('signed LPO upload: what is accepted', () => {
  it('takes a plain PDF, JPEG or PNG and reports what it really is', () => {
    expect(check('application/pdf', pdf())).toEqual({ ok: true, kind: 'pdf', contentType: 'application/pdf' })
    expect(check('image/jpeg', jpg())).toEqual({ ok: true, kind: 'jpg', contentType: 'image/jpeg' })
    expect(check('image/png', png())).toEqual({ ok: true, kind: 'png', contentType: 'image/png' })
    // A camera's few bytes of padding after the end-of-image marker are fine.
    expect(check('image/jpeg', jpg(undefined, Buffer.alloc(64))).ok).toBe(true)
  })
})

describe('signed LPO upload: what is refused', () => {
  it('an empty file, and one over 5 MB', () => {
    expect(check('application/pdf', Buffer.alloc(0))).toMatchObject({ ok: false, status: 422 })
    expect(check('application/pdf', Buffer.concat([pdf(), Buffer.alloc(LPO_MAX_BYTES)]))).toMatchObject({ ok: false, status: 413 })
  })
  it('any type that is not PDF, JPEG or PNG, whatever the bytes are', () => {
    for (const type of ['', 'application/octet-stream', 'text/html', 'image/svg+xml', 'application/zip', 'application/x-msdownload', 'application/msword', 'image/webp', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']) {
      expect(check(type, pdf())).toMatchObject({ ok: false, status: 415 })
    }
  })
  it('a program, script or archive renamed to look like a document', () => {
    const exe = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(600, 0x90)])
    const zip = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(600)])
    const html = Buffer.from('<html><body><script>alert(1)</script></body></html>'.padEnd(600))
    const shell = Buffer.from('#!/bin/sh\nrm -rf /\n'.padEnd(600))
    for (const bytes of [exe, zip, html, shell]) {
      expect(check('application/pdf', bytes)).toMatchObject({ ok: false, status: 415 })
      expect(check('image/jpeg', bytes)).toMatchObject({ ok: false, status: 415 })
      expect(check('image/png', bytes)).toMatchObject({ ok: false, status: 415 })
    }
  })
  it('a file whose bytes are one type and whose declared type is another', () => {
    expect(check('image/png', pdf())).toMatchObject({ ok: false, status: 415 })
    expect(check('application/pdf', jpg())).toMatchObject({ ok: false, status: 415 })
    expect(check('image/jpeg', png())).toMatchObject({ ok: false, status: 415 })
  })
  it('a PDF that runs scripts, launches programs, carries files or submits forms', () => {
    for (const extra of ['/OpenAction << /S /JavaScript /JS (app.alert(1)) >> ', '/AA << /O << /S /JS /JS (x) >> >> ', '/OpenAction << /S /Launch /F (cmd.exe) >> ', '/Names << /EmbeddedFiles 9 0 R >> /Type /EmbeddedFile ', '/AcroForm << /XFA 9 0 R >> ', '/A << /S /SubmitForm /F (http://x) >> ', '/A << /S /ImportData >> ', '/RichMedia 9 0 R ', '/A << /S /GoToE >> ']) {
      expect(check('application/pdf', pdf(extra))).toMatchObject({ ok: false, status: 415 })
    }
  })
  it('the same PDF features hidden with #xx escapes or odd letter case', () => {
    expect(check('application/pdf', pdf('/OpenAction << /S /J#61vaScript /J#53 (x) >> '))).toMatchObject({ ok: false, status: 415 })
    expect(check('application/pdf', pdf('/OpenAction << /S /JAVASCRIPT >> '))).toMatchObject({ ok: false, status: 415 })
    expect(check('application/pdf', pdf('/OpenAction << /S /L#61unch >> '))).toMatchObject({ ok: false, status: 415 })
  })
  it('a password-protected PDF (it cannot be inspected), and a cut-off one', () => {
    expect(check('application/pdf', pdf('/Encrypt 9 0 R '))).toMatchObject({ ok: false, status: 415 })
    const whole = pdf()
    expect(check('application/pdf', whole.subarray(0, whole.length - 8))).toMatchObject({ ok: false, status: 415 })
  })
  it('a picture or PDF with web code inside it (a polyglot)', () => {
    for (const payload of ['<script>fetch("//evil")</script>', '<?php system($_GET[1]); ?>', '<SVG onload=alert(1)>', '<iframe src=x>', '<!DOCTYPE html>', 'JaVaScRiPt:alert(1)']) {
      expect(check('image/jpeg', jpg(Buffer.from(payload.padEnd(400))))).toMatchObject({ ok: false, status: 415 })
      expect(check('image/png', png(Buffer.from(payload.padEnd(400))))).toMatchObject({ ok: false, status: 415 })
      expect(check('application/pdf', Buffer.concat([pdf(), Buffer.from(payload)]))).toMatchObject({ ok: false, status: 415 })
    }
  })
  it('a picture with a second file stuck on the end, or with no end at all', () => {
    const zipTail = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(8000, 0x33)])
    expect(check('image/jpeg', jpg(undefined, zipTail))).toMatchObject({ ok: false, status: 415 })
    expect(check('image/jpeg', Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(400, 0x11)]))).toMatchObject({ ok: false, status: 415 })
    expect(check('image/png', Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(400, 0x22)]))).toMatchObject({ ok: false, status: 415 })
  })
  it('a file too small to be a readable page', () => {
    expect(check('image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xd9]))).toMatchObject({ ok: false, status: 422 })
  })
  it('does not mistake ordinary PDF names for active ones', () => {
    // /JSFoo is not /JS; /Launcher is not /Launch.
    expect(check('application/pdf', pdf('/JSFoo 1 /Launcher 2 ')).ok).toBe(true)
  })
})

describe('signed LPO upload: names and numbers', () => {
  it('detects the kind from bytes alone', () => {
    expect(detectLpoKind(pdf())).toBe('pdf')
    expect(detectLpoKind(Buffer.from('not a file'))).toBeNull()
    expect(detectLpoKind(Buffer.alloc(0))).toBeNull()
  })
  it('keeps an LPO number to letters, digits and - / . _', () => {
    expect(cleanLpoNumber(' lpo-2026/0041 ')).toBe('LPO-2026/0041')
    expect(cleanLpoNumber('PO 77.A')).toBe('PO 77.A')
    for (const bad of ['', 'ab', 'x'.repeat(41), '<script>', 'LPO"; DROP TABLE', '../../etc/passwd', 'LPO\n0041', "LPO'1", 'LPO%00']) expect(cleanLpoNumber(bad)).toBeNull()
  })
  it('names the stored copy from the LPO number, never from the uploaded name', () => {
    expect(lpoFileName('LPO-2026/0041', 'pdf')).toBe('LPO-LPO-2026-0041.pdf')
    expect(lpoFileName('PO 77.A', 'jpg')).toBe('LPO-PO-77-A.jpg')
    expect(lpoFileName('///', 'png')).toBe('LPO-LPO.png')
    for (const kind of ['pdf', 'jpg', 'png'] as const) expect(lpoFileName('A/../../B', kind)).toMatch(/^LPO-[A-Z0-9-]+\.(pdf|jpg|png)$/)
  })
  it('shows the uploader as one plain line', () => {
    expect(cleanUploader('  Jane   Doe ')).toBe('Jane Doe')
    expect(cleanUploader('<img src=x onerror=1>\nAdmin')).toBe('img src=x onerror=1 Admin')
    expect(cleanUploader('')).toBe('Deed Business user')
  })
})
