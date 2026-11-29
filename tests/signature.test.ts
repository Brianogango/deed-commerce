import { describe, expect, it } from "vitest";

import { sign, signatureHeader, verifySignature } from "@/lib/erp/signature";

const secret = "test-secret";
const body = JSON.stringify({ id: "evt_1", type: "catalog.changed", data: { product_ids: ["p1"] } });
const now = 1_800_000_000;

describe("ERP webhook signatures", () => {
  it("accepts a correctly signed, fresh request", () => {
    expect(verifySignature(signatureHeader(secret, now, body), body, secret, now)).toEqual({ ok: true, timestamp: now });
  });

  it("rejects a changed body", () => {
    expect(verifySignature(signatureHeader(secret, now, body), body.replace("p1", "p2"), secret, now).ok).toBe(false);
  });

  it("rejects the wrong secret", () => {
    expect(verifySignature(signatureHeader("other", now, body), body, secret, now).ok).toBe(false);
  });

  it("rejects an old (replayed) request", () => {
    expect(verifySignature(signatureHeader(secret, now - 3600, body), body, secret, now)).toMatchObject({ ok: false, reason: expect.stringMatching(/tolerance/) });
  });

  it("rejects missing or malformed headers and a missing secret", () => {
    expect(verifySignature(null, body, secret, now).ok).toBe(false);
    expect(verifySignature("garbage", body, secret, now).ok).toBe(false);
    expect(verifySignature(`t=${now},v1=zz`, body, secret, now).ok).toBe(false);
    expect(verifySignature(signatureHeader(secret, now, body), body, undefined, now).ok).toBe(false);
  });

  it("accepts any matching v1 during secret rotation", () => {
    const header = `t=${now},v1=${sign("old", now, body)},v1=${sign(secret, now, body)}`;
    expect(verifySignature(header, body, secret, now).ok).toBe(true);
  });
});
