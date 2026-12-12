import "server-only";

import { randomInt } from "node:crypto";
import { cookies } from "next/headers";

import { hashToken } from "../auth/tokens";
import { db } from "../db";
import { decryptSecret } from "./crypto";

/**
 * Authenticator backup codes: ten one-time codes shown once when the
 * authenticator is turned on (or renewed from My profile). Only their hashes
 * are kept; each code works once in place of the 6-digit code.
 */

export const BACKUP_CODE_COUNT = 10;
// No 0/O, 1/I/L: the codes get copied by hand.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function newBackupCode(): string {
  const raw = Array.from({ length: 10 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `${raw.slice(0, 5)}-${raw.slice(5)}`;
}

/** Spaces, dashes and case don't matter when a code is typed back. */
export const normaliseBackupCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
export const looksLikeBackupCode = (raw: string) => normaliseBackupCode(raw).length === 10;
export const hashBackupCode = (code: string) => hashToken(`deed-biz-backup:${normaliseBackupCode(code)}`);

/** New codes for the user, replacing any old ones. Returns the codes to show once. */
export async function issueBackupCodes(userId: string): Promise<string[]> {
  const codes = Array.from({ length: BACKUP_CODE_COUNT }, newBackupCode);
  await db.businessUser.update({ where: { id: userId }, data: { backupCodes: codes.map(hashBackupCode), backupCodesAt: new Date() } });
  return codes;
}

/** Uses up a backup code. Returns how many are left, or null when the code isn't one of theirs (or was used). */
export async function redeemBackupCode(userId: string, raw: string): Promise<number | null> {
  if (!looksLikeBackupCode(raw)) return null;
  const h = hashBackupCode(raw);
  // One statement takes the code out, so two requests can't both use it (or bring back another used one).
  const rows = await db.$queryRaw<{ left: number }[]>`
    UPDATE "BusinessUser" SET "backupCodes" = array_remove("backupCodes", ${h})
    WHERE "id" = ${userId} AND ${h} = ANY("backupCodes")
    RETURNING cardinality("backupCodes")::int AS "left"`;
  return rows.length ? rows[0]!.left : null;
}

/** New codes ride, encrypted, in a short cookie to the one page that shows them. */
export const BACKUP_COOKIE = "deed_biz_backup";

/** The codes waiting to be shown to this user, if any. */
export async function pendingBackupCodes(userId: string): Promise<string[] | null> {
  const raw = (await cookies()).get(BACKUP_COOKIE)?.value;
  if (!raw) return null;
  try {
    const v = JSON.parse(decryptSecret(raw)) as { u?: string; c?: unknown };
    return v.u === userId && Array.isArray(v.c) ? v.c.map(String) : null;
  } catch {
    return null;
  }
}
