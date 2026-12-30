/**
 * Deed Business signs a person out after a while with no activity, and in any case some hours
 * after they signed in. The rules live here, shared by the server (which enforces them) and the
 * browser (which keeps the session alive while the person is active, and warns before it ends).
 *
 * The server holds one deadline per session. It is moved forward only by a sign of real activity
 * from the browser (a key, a click, a scroll), never by the page's own background requests, and
 * never past the hard limit.
 */

/** Signed out after this long with no activity. */
export const IDLE_MINUTES = 30;
/** Signed out this long after signing in, however active. */
export const HARD_HOURS = 12;
/** The warning shows this long before the deadline. */
export const WARN_SECONDS = 120;
/** While active, the browser tells the server at most this often. */
export const PING_EVERY_MS = 60_000;

const IDLE_MS = IDLE_MINUTES * 60_000;
const HARD_MS = HARD_HOURS * 3_600_000;

/** When a session started at `createdAt` and last active at `now` ends: the idle limit, capped by the hard limit. */
export function idleDeadline(createdAt: Date, now: number): Date {
  return new Date(Math.min(createdAt.getTime() + HARD_MS, now + IDLE_MS));
}

/** True when the deadline is the hard limit: being active cannot move it any further. */
export function atHardLimit(createdAt: Date, deadline: Date): boolean {
  return deadline.getTime() >= createdAt.getTime() + HARD_MS;
}

/**
 * Saving a new deadline is skipped when it differs from the old one by less than a minute.
 * It may move back as well as forward: a session opened before idle sign-out existed carries a
 * 12-hour deadline, and its first sign of activity brings it onto the 30-minute rule.
 */
export function worthSaving(current: Date, next: Date): boolean {
  return Math.abs(next.getTime() - current.getTime()) >= 60_000;
}

export type IdleView = { secondsLeft: number; warn: boolean; out: boolean };

/** What the browser shows for a deadline: nothing, the warning with its countdown, or signed out. */
export function idleView(deadlineMs: number, now: number): IdleView {
  const secondsLeft = Math.max(0, Math.ceil((deadlineMs - now) / 1000));
  return { secondsLeft, warn: secondsLeft > 0 && secondsLeft <= WARN_SECONDS, out: secondsLeft <= 0 };
}

/** "1 minute 5 seconds", "40 seconds": the countdown in words. */
export function countdownWords(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  const mins = m ? `${m} minute${m === 1 ? "" : "s"}` : "";
  const secs = r || !m ? `${r} second${r === 1 ? "" : "s"}` : "";
  return [mins, secs].filter(Boolean).join(" ");
}
