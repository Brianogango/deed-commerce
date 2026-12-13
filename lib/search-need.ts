/**
 * A search written as a need ("laptop for design school under 60k", "printa ya ofisi chini ya 30k")
 * rather than a model name: three or more words, or a use or budget word. Such searches get the AI
 * reading on the results page and an "Ask Deed AI" row in the header suggestions. Small on purpose:
 * the header loads it in the browser.
 */
export function looksLikeANeed(q: string): boolean {
  const words = q.trim().split(/\s+/).filter((w) => w.length > 1);
  return words.length >= 3 || (words.length >= 2 && /\b(for|under|below|budget|ya|kwa|chini)\b/i.test(q));
}
