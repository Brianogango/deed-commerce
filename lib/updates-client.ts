import { type CustomerUpdate, unseenCount } from "./order-updates";

/**
 * The browser's copy of the customer's updates (lib/order-updates.ts): one request for the whole
 * page, asked again every minute while the tab is in view. "Seen" is remembered in this browser
 * (the notifications page marks them); "announced" too, so a notice slides in once, not on every page.
 */
const SEEN = "deed:updates-seen";
const SAID = "deed:updates-said";
const EVERY_MS = 60_000;

type State = { items: CustomerUpdate[]; seenAt: number; signedIn: boolean };
let state: State = { items: [], seenAt: 0, signedIn: false };
const empty = state;
const subs = new Set<() => void>();
let started = false;
let announce: ((fresh: CustomerUpdate[]) => void) | null = null;

const read = (key: string): number | null => {
  try {
    const v = Number(localStorage.getItem(key));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
};
const write = (key: string, value: number) => {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    /* private mode: the count simply comes back on the next page */
  }
};
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  subs.forEach((f) => f());
};

/** Signed out for certain (the header remembers it): no point asking. */
function knownSignedOut(): boolean {
  try {
    const me = JSON.parse(localStorage.getItem("deed:me") ?? "null") as { signedIn?: boolean } | null;
    return me?.signedIn === false;
  } catch {
    return false;
  }
}

async function load() {
  if (document.visibilityState !== "visible" || knownSignedOut()) return;
  const lang = document.querySelector(".lang-root")?.getAttribute("lang")?.startsWith("sw") ? "sw" : "en";
  let body: { signedIn?: boolean; items?: CustomerUpdate[] };
  try {
    const res = await fetch(`/api/account/updates?lang=${lang}`, { cache: "no-store" });
    if (!res.ok) return;
    body = await res.json();
  } catch {
    return; // offline: try again on the next tick
  }
  if (!body.signedIn) {
    set({ items: [], signedIn: false });
    return;
  }
  const items = Array.isArray(body.items) ? body.items : [];
  const now = Date.now();
  // The first visit with this in place starts from now: old orders are not announced all at once.
  let seenAt = read(SEEN);
  if (seenAt === null) write(SEEN, (seenAt = now));
  let saidAt = read(SAID);
  if (saidAt === null) write(SAID, (saidAt = now));
  const fresh = items.filter((i) => new Date(i.at).getTime() > saidAt!);
  if (fresh.length) {
    write(SAID, Math.max(...fresh.map((i) => new Date(i.at).getTime())));
    announce?.(fresh);
  }
  set({ items, seenAt, signedIn: true });
}

/** Start asking (once per page). `onFresh` gets updates that have not been announced in this browser yet. */
export function startUpdates(onFresh: (fresh: CustomerUpdate[]) => void): () => void {
  announce = onFresh;
  if (started) return () => {};
  started = true;
  void load();
  const timer = window.setInterval(() => void load(), EVERY_MS);
  const onShow = () => void load();
  document.addEventListener("visibilitychange", onShow);
  return () => {
    started = false;
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onShow);
  };
}

/** The customer has looked at their updates: the count goes back to nothing. */
export function markUpdatesSeen(): number {
  const before = read(SEEN) ?? 0;
  const now = Date.now();
  write(SEEN, now);
  set({ seenAt: now });
  return before;
}

export const subscribeUpdates = (f: () => void) => {
  subs.add(f);
  return () => {
    subs.delete(f);
  };
};
export const updatesSnapshot = () => state;
export const updatesServerSnapshot = () => empty;
export const unseenUpdates = (s: State) => (s.signedIn ? unseenCount(s.items, s.seenAt) : 0);
