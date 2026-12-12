/**
 * Typo tolerance for short place and product words: "kilimni" finds Kilimani, "nakru" finds Nakuru.
 * One slip is allowed in words of 4–7 letters and two in longer words; shorter words must match
 * exactly. A slip is one letter missing, added, changed, or two letters swapped.
 */

/** Optimal string alignment distance, stopping early once it passes max. */
export function editDistance(a: string, b: string, max = 2): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2]! + 1);
      cur[j] = v;
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length]!;
}

export const allowedSlips = (word: string): number => (word.length >= 8 ? 2 : word.length >= 4 ? 1 : 0);

/**
 * Whether a typed word is close to a word in the text: close to the whole word, or to its
 * start while the shopper is still typing ("kilim" → "kilimani", "kilimn" → "kilimani").
 */
export function nearWord(typed: string, text: string): boolean {
  const slips = allowedSlips(typed);
  if (!slips) return false;
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .some((w) => editDistance(typed, w, slips) <= slips || (w.length > typed.length && editDistance(typed, w.slice(0, typed.length), slips) <= slips));
}

/** Every typed word is in the text, or close to a word in it. */
export function nearMatch(query: string, text: string): boolean {
  const hay = text.toLowerCase();
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return words.length > 0 && words.every((w) => hay.includes(w) || nearWord(w, hay));
}
