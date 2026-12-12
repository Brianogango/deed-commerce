"use server";

import { requestMeta } from "@/lib/auth/request";
import { normalizeRepairNumber, trackRepair, type TrackedRepair } from "@/lib/erp/repairs";
import { normaliseKenyanPhone } from "@/lib/phone";
import { allow } from "@/lib/rate-limit";

export interface TrackState {
  number?: string;
  phone?: string;
  error?: "number" | "phone" | "not_found" | "limited" | "unavailable";
  repair?: TrackedRepair;
}

/**
 * Public: a repair's progress for whoever has its job number and the phone
 * number it was booked with. Nothing else about the customer is shown, and a
 * wrong phone reads exactly like an unknown job.
 */
export async function trackRepairAction(_prev: TrackState, form: FormData): Promise<TrackState> {
  const typedNumber = String(form.get("number") ?? "").slice(0, 60);
  const typedPhone = String(form.get("phone") ?? "").slice(0, 30);
  const back = { number: typedNumber, phone: typedPhone };
  const number = normalizeRepairNumber(typedNumber);
  if (!number) return { ...back, error: "number" };
  const phone = normaliseKenyanPhone(typedPhone);
  if (!phone) return { ...back, error: "phone" };
  const ip = (await requestMeta()).ip ?? "unknown";
  // Per visitor, and per job so a job's phone number can't be guessed from many addresses.
  const ok = allow(`track:${ip}`, [{ ms: 15 * 60_000, max: 10 }, { ms: 24 * 3600_000, max: 40 }]).ok && allow(`track-job:${number}`, [{ ms: 3600_000, max: 8 }]).ok;
  if (!ok) return { ...back, error: "limited" };
  try {
    const repair = await trackRepair(number, phone);
    return repair ? { ...back, repair } : { ...back, error: "not_found" };
  } catch (err) {
    console.error("[repair-track]", err);
    return { ...back, error: "unavailable" };
  }
}
