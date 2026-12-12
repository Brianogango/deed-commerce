/**
 * Saved items for guests (A3.11): kept in this browser only, never sent to Deed until the shopper
 * signs in, when they move to the account (and can then get price alerts by SMS).
 */
export const LOCAL_SAVED = "deed:saved";
const MAX_LOCAL = 50;

export function readLocalSaved(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(LOCAL_SAVED) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, MAX_LOCAL) : [];
  } catch {
    return [];
  }
}

export function writeLocalSaved(ids: string[]): void {
  try {
    if (ids.length) localStorage.setItem(LOCAL_SAVED, JSON.stringify([...new Set(ids)].slice(0, MAX_LOCAL)));
    else localStorage.removeItem(LOCAL_SAVED);
  } catch {
    /* private browsing: nothing kept */
  }
}
