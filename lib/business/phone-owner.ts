import { db } from "@/lib/db";

export const PHONE_TAKEN = "That mobile number is already on another Deed Business account. Each person needs their own number, because password reset codes go to it.";

/** True when another active Deed Business user already has this (normalised) mobile number. */
export async function phoneTaken(phone: string, exceptUserId?: string): Promise<boolean> {
  const other = await db.businessUser.findFirst({ where: { phone, active: true, ...(exceptUserId ? { id: { not: exceptUserId } } : {}) }, select: { id: true } });
  return other !== null;
}
