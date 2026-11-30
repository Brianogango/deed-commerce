"use client";

import { type ReactNode, useEffect, useState, useTransition } from "react";

import { toggleSavedAction } from "@/app/account/saved/actions";

// One request per page for every Save button on it.
let state: { signedIn: boolean; ids: Set<string> } | null = null;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();
function load() {
  pending ??= fetch("/api/saved", { cache: "no-store" })
    .then((r) => r.json())
    .then((j: { signedIn: boolean; ids: string[] }) => {
      state = { signedIn: j.signedIn, ids: new Set(j.ids) };
      listeners.forEach((l) => l());
    })
    .catch(() => {
      state = { signedIn: false, ids: new Set() };
    });
  return pending;
}

/** Save an item and set a price alert later (A3.11). Guests are asked to sign in first. */
export function SaveButton({ productId, variant, icons }: { productId: string; variant: "heart" | "link"; icons: { off: ReactNode; on: ReactNode } }) {
  const [, force] = useState(0);
  const [busy, start] = useTransition();
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    void load();
    return () => {
      listeners.delete(l);
    };
  }, []);
  const saved = state?.ids.has(productId) ?? false;
  const onClick = () =>
    start(async () => {
      const r = await toggleSavedAction(productId);
      if (r.signIn) {
        window.location.assign(`/sign-in?next=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      if (state && typeof r.saved === "boolean") {
        if (r.saved) state.ids.add(productId);
        else state.ids.delete(productId);
        listeners.forEach((l) => l());
      }
    });
  if (variant === "heart") {
    return (
      <button type="button" className={`save-heart${saved ? " is-saved" : ""}`} aria-pressed={saved} aria-label={saved ? "Saved. Remove from saved items" : "Save for later"} disabled={busy} onClick={onClick}>
        {saved ? icons.on : icons.off}
      </button>
    );
  }
  return (
    <button type="button" className="text-link link-plain save-link" aria-pressed={saved} disabled={busy} onClick={onClick}>
      {saved ? icons.on : icons.off} {saved ? "Saved" : "Save"} ›
    </button>
  );
}
