"use client";

import { type ReactNode, useEffect, useState } from "react";

import { mergeSavedAction, toggleSavedAction } from "@/app/[lang]/account/saved/actions";
import { useText } from "@/components/LangProvider";
import { notify } from "@/lib/notify";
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
  const t = useText({
    en: { remove: "Saved. Remove from saved items", save: "Save for later", saved: "Saved", saveShort: "Save", savedNote: "Saved for later.", see: "See saved", failed: "That didn't save. Check your connection and try again." },
    sw: { remove: "Imehifadhiwa. Ondoa kwenye ulivyohifadhi", save: "Hifadhi kwa baadaye", saved: "Imehifadhiwa", saveShort: "Hifadhi", savedNote: "Imehifadhiwa kwa baadaye.", see: "Angalia", failed: "Haikuhifadhiwa. Angalia mtandao wako kisha ujaribu tena." },
  });
  const [, force] = useState(0);
  // The heart fills the moment it is tapped; the server is told in the background and the heart
  // goes back only if that fails.
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    void load();
    return () => {
      listeners.delete(l);
    };
  }, []);
  const saved = state?.ids.has(productId) ?? false;
  const flip = (on: boolean) => {
    if (!state) return;
    if (on) state.ids.add(productId);
    else state.ids.delete(productId);
    listeners.forEach((l) => l());
  };
  const onClick = async () => {
    if (busy) return;
    if (state && !state.signedIn) {
      const on = !state.ids.has(productId);
      flip(on);
      writeLocalSaved([...state.ids]);
      // The heart fills where it was tapped; the notice says where the item went.
      if (on) notify.ok(t.savedNote, { label: t.see, href: "/account/saved" });
      return;
    }
    const was = state?.ids.has(productId) ?? false;
    flip(!was);
    setBusy(true);
    try {
      const r = await toggleSavedAction(productId);
      if (r.signIn) {
        flip(was);
        window.location.assign(`/sign-in?next=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      if (typeof r.saved === "boolean") {
        flip(r.saved);
        if (r.saved) notify.ok(t.savedNote, { label: t.see, href: "/account/saved" });
      } else {
        flip(was);
        notify.error(t.failed);
      }
    } catch {
      // The heart goes back; without a word that looked like the tap was ignored.
      flip(was);
      notify.error(t.failed);
    } finally {
      setBusy(false);
    }
  };
  if (variant === "heart") {
    return (
      <button type="button" className={`save-heart${saved ? " is-saved" : ""}`} aria-pressed={saved} aria-label={saved ? t.remove : t.save} aria-busy={busy || undefined} onClick={() => void onClick()}>
        {saved ? icons.on : icons.off}
      </button>
    );
  }
  return (
    <button type="button" className="text-link link-plain save-link" aria-pressed={saved} aria-busy={busy || undefined} onClick={() => void onClick()}>
      {saved ? icons.on : icons.off} {saved ? t.saved : t.saveShort} ›
    </button>
  );
}
