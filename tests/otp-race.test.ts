import { beforeEach, describe, expect, it, vi } from "vitest";

// A stand-in for the otpCode table whose updateMany is conditional and atomic per call, like Postgres.
type Row = { id: string; phone: string; purpose: string; codeHash: string; attempts: number; maxAttempts: number; consumedAt: Date | null; expiresAt: Date; createdAt: Date };
const rows: Row[] = [];
const tick = () => new Promise((r) => setTimeout(r, 0));
const matches = (r: Row, w: Record<string, unknown>) =>
  (w.id === undefined || r.id === w.id) &&
  (w.consumedAt !== null || r.consumedAt === null) &&
  (!(w.attempts as { lt?: number })?.lt || r.attempts < (w.attempts as { lt: number }).lt);

vi.mock("server-only", () => ({}));
vi.mock("@/lib/sms", () => ({ sendSms: vi.fn() }));
vi.mock("@/lib/db", () => ({
  db: {
    otpCode: {
      findFirst: async ({ where }: { where: { phone: string } }) => (await tick(), rows.filter((r) => r.phone === where.phone && !r.consumedAt).at(-1) ?? null),
      findUnique: async ({ where }: { where: { id: string } }) => (await tick(), rows.find((r) => r.id === where.id) ?? null),
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: { attempts?: { increment: number }; consumedAt?: Date } }) => {
        await tick();
        const hit = rows.filter((r) => matches(r, where));
        for (const r of hit) {
          if (data.attempts) r.attempts += data.attempts.increment;
          if (data.consumedAt) r.consumedAt = data.consumedAt;
        }
        return { count: hit.length };
      },
    },
  },
}));

const { verifyCode } = await import("@/lib/auth/otp");
const { hashCode } = await import("@/lib/auth/tokens");

describe("sign-in code tries under a burst", () => {
  beforeEach(() => {
    rows.length = 0;
    rows.push({ id: "c1", phone: "+254700000001", purpose: "SIGN_IN", codeHash: hashCode("+254700000001", "123456"), attempts: 0, maxAttempts: 5, consumedAt: null, expiresAt: new Date(Date.now() + 600_000), createdAt: new Date() });
  });

  it("50 parallel wrong guesses use exactly 5 tries; the rest are refused without a comparison", async () => {
    const guesses = Array.from({ length: 50 }, (_, i) => String(200000 + i));
    const results = await Promise.all(guesses.map((g) => verifyCode("+254700000001", g)));
    expect(rows[0]!.attempts).toBe(5);
    // Only five guesses were ever compared; every reply is a refusal ("wrong" or "locked").
    expect(results.every((r) => !r.ok && (r.reason === "wrong" || r.reason === "locked"))).toBe(true);
    expect(results.every((r) => !r.ok)).toBe(true);
    // Locked now: even the right code is refused.
    expect(await verifyCode("+254700000001", "123456")).toEqual({ ok: false, reason: "locked" });
  });

  it("the right code still signs in, once", async () => {
    const [a, b] = await Promise.all([verifyCode("+254700000001", "123456"), verifyCode("+254700000001", "123456")]);
    expect([a, b].filter((r) => r.ok).length).toBe(1);
  });
});
