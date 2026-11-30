"use client";

/** Compare list and recently viewed live in the browser only; nothing about browsing is stored on the server. */
export const COMPARE_KEY = "deed:compare";
export const RECENT_KEY = "deed:recent";
export const MAX_COMPARE = 4;
export const MAX_RECENT = 12;

export function readIds(key: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length < 100) : [];
  } catch {
    return [];
  }
}

export function writeIds(key: string, ids: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    /* private mode: the feature just doesn't remember */
  }
  window.dispatchEvent(new CustomEvent("deed:ids", { detail: key }));
}
