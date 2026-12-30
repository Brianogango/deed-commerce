import { describe, expect, it } from "vitest";

import { HARD_HOURS, IDLE_MINUTES, WARN_SECONDS, atHardLimit, countdownWords, idleDeadline, idleView, worthSaving } from "@/lib/business/idle";

const at = (iso: string) => new Date(iso);
const MIN = 60_000;

describe("Deed Business idle sign-out", () => {
  const signedIn = at("2026-12-30T06:00:00Z");

  it("ends a session 30 minutes after the last activity", () => {
    expect(IDLE_MINUTES).toBe(30);
    expect(idleDeadline(signedIn, signedIn.getTime())).toEqual(at("2026-12-30T06:30:00Z"));
    expect(idleDeadline(signedIn, at("2026-12-30T09:10:00Z").getTime())).toEqual(at("2026-12-30T09:40:00Z"));
  });

  it("never runs past 12 hours from signing in, however active", () => {
    expect(HARD_HOURS).toBe(12);
    const late = idleDeadline(signedIn, at("2026-12-30T17:45:00Z").getTime());
    expect(late).toEqual(at("2026-12-30T18:00:00Z"));
    expect(atHardLimit(signedIn, late)).toBe(true);
    expect(atHardLimit(signedIn, idleDeadline(signedIn, at("2026-12-30T17:00:00Z").getTime()))).toBe(false);
  });

  it("saves a new deadline only when it moves by a minute or more", () => {
    const current = at("2026-12-30T06:30:00Z");
    expect(worthSaving(current, at("2026-12-30T06:30:59Z"))).toBe(false);
    expect(worthSaving(current, at("2026-12-30T06:31:00Z"))).toBe(true);
    expect(worthSaving(current, at("2026-12-30T06:29:30Z"))).toBe(false);
  });

  it("brings a session opened under the old 12-hour rule onto the 30-minute rule at its first activity", () => {
    const old = at("2026-12-30T18:00:00Z"); // signed in at 06:00 with the old fixed deadline
    const next = idleDeadline(signedIn, at("2026-12-30T07:00:00Z").getTime());
    expect(next).toEqual(at("2026-12-30T07:30:00Z"));
    expect(worthSaving(old, next)).toBe(true);
  });

  it("warns in the last two minutes and is out at the deadline", () => {
    const deadline = at("2026-12-30T06:30:00Z").getTime();
    expect(WARN_SECONDS).toBe(120);
    expect(idleView(deadline, deadline - 5 * MIN)).toEqual({ secondsLeft: 300, warn: false, out: false });
    expect(idleView(deadline, deadline - 2 * MIN)).toEqual({ secondsLeft: 120, warn: true, out: false });
    expect(idleView(deadline, deadline - 500)).toEqual({ secondsLeft: 1, warn: true, out: false });
    expect(idleView(deadline, deadline)).toEqual({ secondsLeft: 0, warn: false, out: true });
    expect(idleView(deadline, deadline + 3 * 3_600_000).out).toBe(true);
  });

  it("says the countdown in words", () => {
    expect(countdownWords(120)).toBe("2 minutes");
    expect(countdownWords(65)).toBe("1 minute 5 seconds");
    expect(countdownWords(40)).toBe("40 seconds");
    expect(countdownWords(1)).toBe("1 second");
    expect(countdownWords(0)).toBe("0 seconds");
  });
});
