import { beforeEach, describe, expect, it, vi } from "vitest";

// A fake database with one unused reset link. Reads are snapshots; only the
// conditional updateMany decides who claims the link, as Postgres would.
const row = { id: "r1", userId: "u1", usedAt: null as Date | null, expiresAt: new Date(Date.now() + 60_000), user: { active: true } };
const passwordsSet: string[] = [];
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  db: {
    businessPasswordReset: {
      findUnique: vi.fn(async () => ({ ...row })),
      update: vi.fn(async () => { row.usedAt = new Date(); return row; }),
      updateMany: vi.fn(async ({ where }: { where: { id: string; usedAt: null } }) => {
        if (where.id !== row.id || row.usedAt !== null || where.usedAt !== null) return { count: 0 };
        row.usedAt = new Date();
        return { count: 1 };
      }),
    },
    businessUser: { update: vi.fn(async ({ data }: { data: { passwordHash: string } }) => { passwordsSet.push(data.passwordHash); }) },
    businessSession: { updateMany: vi.fn(async () => ({ count: 0 })) },
  },
}));

import { resetWithLink } from "@/lib/business/passwords";

describe("an administrator's reset link", () => {
  beforeEach(() => { row.usedAt = null; passwordsSet.length = 0; });

  it("sets one password when the link is submitted twice at the same moment", async () => {
    const both = await Promise.all([resetWithLink("t", "green tractor in the hills"), resetWithLink("t", "blue canoe on the river")]);
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(passwordsSet).toHaveLength(1);
  });

  it("refuses a link that was already used", async () => {
    expect(await resetWithLink("t", "green tractor in the hills")).toMatchObject({ ok: true });
    expect(await resetWithLink("t", "blue canoe on the river")).toMatchObject({ ok: false });
  });
});
