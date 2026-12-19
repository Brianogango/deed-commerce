import "server-only";

import { db } from "./db";

/**
 * Training academy (A5.8): short courses on products, selling and the rules.
 * Required courses gate new features: Sell opens once they're passed.
 *
 * TODO(content): Deed's Xpress manager owns the course list and wording; these
 * first courses restate only rules already in the plan (§9, §20, A5) and the
 * published grade guide (A1.19), so they need review rather than new policy.
 */

export interface Course {
  id: string;
  title: string;
  minutes: number;
  required: boolean;
  /** Required courses must be passed within this many days of joining. */
  dueDays?: number;
  isNew?: boolean;
  lessons: { title: string; text: string }[];
  quiz: { q: string; options: string[]; answer: number }[];
}

export const COURSES: Course[] = [
  {
    id: "handling-orders",
    title: "Handling Deed orders",
    minutes: 8,
    required: true,
    dueDays: 7,
    lessons: [
      { title: "Scan every parcel in", text: "When the rider arrives, scan each parcel in the app. Custody moves to you the moment you scan, so check the seal before you do. A parcel that isn't scanned isn't yours to hand over." },
      { title: "Paid orders only", text: "The app only lets you hand over an order Deed has marked paid. If it says unpaid, the parcel stays on your shelf, whatever the customer shows you." },
      { title: "The customer's code", text: "Deed sends the collection code to the customer by SMS. You never see it and never ask for it in advance: the customer types it or reads it out at hand-over, and the app checks it. After five wrong tries the order locks for 15 minutes; the customer can ask for a new code by SMS." },
      { title: "No money changes hands", text: "Customers pay Deed directly by M-Pesa or card. Never take cash, or M-Pesa to your own number, for Deed goods." },
    ],
    quiz: [
      { q: "A customer arrives without the SMS code but shows their ID. What do you do?", options: ["Hand it over; the ID matches", "Ask them to request a new code by SMS from Deed", "Phone Deed and ask for the code"], answer: 1 },
      { q: "The app shows the order as unpaid, and the customer offers cash. You…", options: ["Take the cash and send it to Deed", "Keep the parcel; they pay Deed by M-Pesa first", "Hand it over and note it"], answer: 1 },
      { q: "When does a parcel become your responsibility?", options: ["When you scan it in", "When the customer collects it", "When the rider leaves"], answer: 0 },
    ],
  },
  {
    id: "spotting-fraud",
    title: "Spotting fraud",
    minutes: 7,
    required: true,
    dueDays: 14,
    lessons: [
      { title: "Your own purchases", text: "Agents don't earn on their own purchases. Deed flags any sale where the customer's phone, the paying number, the device or the address matches yours, and holds the commission for review." },
      { title: "Unusual repeat buyers", text: "One customer buying through you again and again, unusually often, is flagged too. If something feels off, add a note to a lead or call Deed rather than going ahead." },
      { title: "Commission waits for returns", text: "Sale commission is held until the return window closes, so a returned order cancels its commission." },
    ],
    quiz: [
      { q: "Your cousin uses your phone number to buy a laptop through your link. What happens to the commission?", options: ["Paid as normal", "Held for review", "Doubled"], answer: 1 },
      { q: "When is sale commission paid?", options: ["The same day", "After the return window closes", "When the rider delivers"], answer: 1 },
      { q: "A customer returns a laptop within the window. Your commission on it…", options: ["Is cancelled", "Is kept", "Moves to the next sale"], answer: 0 },
    ],
  },
  {
    id: "renewed-grades",
    title: "Renewed grades explained",
    minutes: 6,
    required: false,
    lessons: [
      { title: "Only Deed grades", text: "Grades come only from Deed's own bench test. Words like \"Ref\", \"Refurb\" or \"Ex-UK\" from other sellers are never Deed grades." },
      { title: "Grade A and Grade B", text: "Grade A: battery health 80% or more, no screen marks or dead pixels, light wear only, keys like new. Grade B: battery 70% or more, light screen marks but no dead pixels, visible scuffs or small dents, all keys work. Both carry a 6-month warranty." },
      { title: "Show the passport", text: "Every renewed laptop has its own test results on its page: battery and storage health, checks passed, cosmetic notes, the technician and date. Show the customer the page, not your opinion." },
    ],
    quiz: [
      { q: "Minimum battery health for Grade A?", options: ["70%", "80%", "90%"], answer: 1 },
      { q: "Warranty on a Grade B renewed laptop?", options: ["None", "3 months", "6 months"], answer: 2 },
      { q: "A customer asks if an \"Ex-UK\" laptop from another shop is Grade A. You say…", options: ["Yes, Ex-UK means Grade A", "Only Deed's bench test gives a grade", "Grade B"], answer: 1 },
    ],
  },
  {
    id: "payment-links",
    title: "Selling with payment links",
    minutes: 5,
    required: false,
    isNew: true,
    lessons: [
      { title: "Build the cart", text: "In Sell, add what the customer wants. You see the price and what you earn: 1.5% of each sale." },
      { title: "Send the link", text: "Enter the customer's phone and send. They get an SMS to pay Deed by M-Pesa or card, and collect at your point." },
      { title: "When you earn", text: "Your commission shows as pending until the customer has the item and the return window has closed. Then it's due, and paid on the weekly payout less 5% withholding tax." },
    ],
    quiz: [
      { q: "Who does the customer pay?", options: ["You", "Deed, by M-Pesa or card", "The rider"], answer: 1 },
      { q: "Commission on a KES 42,000 sale?", options: ["KES 420", "KES 630", "KES 4,200"], answer: 1 },
      { q: "When does a sale's commission become due?", options: ["When the link is sent", "After hand-over and the return window", "When the customer opens the link"], answer: 1 },
    ],
  },
];

export async function progress(agentId: string) {
  const rows = await db.agentCourseProgress.findMany({ where: { agentId } });
  return new Map(rows.map((r) => [r.courseId, r]));
}

/** Sell opens once every required course is passed (A5.8: required courses gate new features). */
export async function sellUnlocked(agentId: string): Promise<{ ok: boolean; missing: Course[] }> {
  const done = await progress(agentId);
  const { courses } = await import("./store-content");
  const missing = (await courses()).filter((c) => c.required && !done.has(c.id));
  return { ok: missing.length === 0, missing };
}

export function courseDue(c: Course, joined: Date): Date | null {
  return c.dueDays ? new Date(joined.getTime() + c.dueDays * 86_400_000) : null;
}

/** Marks a course passed only when every answer is right; returns the wrong question numbers otherwise. */
export async function submitQuiz(agentId: string, courseId: string, answers: number[]): Promise<{ ok: true } | { ok: false; wrong: number[] }> {
  const { courses } = await import("./store-content");
  const c = (await courses()).find((x) => x.id === courseId);
  if (!c) return { ok: false, wrong: [] };
  const wrong = c.quiz.map((q, i) => (answers[i] === q.answer ? -1 : i)).filter((i) => i >= 0);
  if (wrong.length) return { ok: false, wrong };
  await db.agentCourseProgress.upsert({ where: { agentId_courseId: { agentId, courseId } }, update: { score: c.quiz.length }, create: { agentId, courseId, score: c.quiz.length } });
  return { ok: true };
}
