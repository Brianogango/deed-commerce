"use client";

import { type ReactNode, useEffect, useState, useTransition } from "react";

import { mergeSavedAction, toggleSavedAction } from "@/app/[lang]/account/saved/actions";
import { useText } from "@/components/LangProvider";
import { readLocalSaved, writeLocalSaved } from "@/lib/saved-local";

// One request per page for every Save button on it.
let state: { signedIn: boolean; ids: Set<string> } | null = null;
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();
function load() {
  pending ??= fetch("/api/saved", { cache: "no-store" })
    .then((r) => r.json())
    .then(async (j: { signedIn: boolean; ids: string[] }) => {
      const local = readLocalSaved();
      // Guests: the hearts they tapped live in this browser. Signed in: those move to the account once.
      if (j.signedIn && local.length) {
        writeLocalSaved([]);
        await mergeSavedAction(local).catch(() => null);
      }
      state = { signedIn: j.signedIn, ids: new Set(j.signedIn ? [...j.ids, ...local] : local) };
      listeners.forEach((l) => l());
    })
    .catch(() => {
      state = { signedIn: false, ids: new Set() };
    });
  return pending;
}

/** Save an item and set a price alert later (A3.11). Guests' saved items stay in the browser until they sign in. */
export function SaveButton({ productId, variant, icons }: { productId: string; variant: "heart" | "link"; icons: { off: ReactNode; on: ReactNode } }) {
  const t = useText({ en: { remove: "Saved. Remove from saved items", save: "Save for later", saved: "Saved", saveShort: "Save" }, sw: { remove: "Imehifadhiwa. Ondoa kwenye ulivyohifadhi", save: "Hifadhi kwa baadaye", saved: "Imehifadhiwa", saveShort: "Hifadhi" } });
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
      if (state && !state.signedIn) {
        if (state.ids.has(productId)) state.ids.delete(productId);
        else state.ids.add(productId);
        writeLocalSaved([...state.ids]);
        listeners.forEach((l) => l());
        return;
      }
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
      <button type="button" className={`save-heart${saved ? " is-saved" : ""}`} aria-pressed={saved} aria-label={saved ? t.remove : t.save} disabled={busy} onClick={onClick}>
        {saved ? icons.on : icons.off}
      </button>
    );
  }
  return (
    <button type="button" className="text-link link-plain save-link" aria-pressed={saved} disabled={busy} onClick={onClick}>
      {saved ? icons.on : icons.off} {saved ? t.saved : t.saveShort} ›
    </button>
  );
}
