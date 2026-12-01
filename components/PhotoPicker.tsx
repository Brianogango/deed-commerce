"use client";

import { useLang } from "@/components/LangProvider";
import { texts } from "@/lib/i18n/texts";

import { useEffect, useState } from "react";

/**
 * Adds 2–4 photos (§13). Each is resized in the browser to at most 1600 px and
 * sent as JPEG, so uploads stay small on mobile data.
 */
const T = texts({
  en: { failed: "Upload failed.", alt: "Your photo", remove: "Remove photo", adding: "Adding…", add: "+ Add photo", count: (n: number, min: number, max: number) => `${n} of ${min}–${max} photos` },
  sw: { failed: "Imeshindwa kupakia.", alt: "Picha yako", remove: "Ondoa picha", adding: "Inaongeza…", add: "+ Ongeza picha", count: (n: number, min: number, max: number) => `Picha ${n} kati ya ${min}–${max}` },
});

export function PhotoPicker({ name, purpose, min = 2, max = 4, hint, onCount, accept = "image/*" }: { name: string; purpose: "trade_in" | "return" | "agent_shop" | "agent_kyc"; accept?: string; min?: number; max?: number; hint?: string; onCount?: (n: number) => void }) {
  const t = T[useLang()];
  const [photos, setPhotos] = useState<{ id: string; url: string; pdf?: boolean }[]>([]);
  useEffect(() => onCount?.(photos.length), [photos.length, onCount]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function resize(file: File): Promise<Blob> {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("resize failed"))), "image/jpeg", 0.82));
  }

  async function add(files: FileList | null) {
    if (!files) return;
    setError(null);
    setBusy(true);
    try {
      for (const f of [...files].slice(0, max - photos.length)) {
        const pdf = f.type === "application/pdf";
        const blob = pdf ? f : await resize(f).catch(() => f);
        const body = new FormData();
        body.set("file", new File([blob], pdf ? "document.pdf" : "photo.jpg", { type: blob.type || "image/jpeg" }));
        body.set("purpose", purpose);
        const r = await fetch("/api/uploads", { method: "POST", body });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error ?? t.failed);
        setPhotos((p) => [...p, { id: j.id, url: URL.createObjectURL(blob), pdf }]);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="photo-picker">
      {photos.map((p) => (
        <input key={p.id} type="hidden" name={name} value={p.id} />
      ))}
      <div className="photo-grid">
        {photos.map((p) => (
          <figure key={p.id}>
            {p.pdf ? (
              <span className="photo-doc">PDF</span>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.url} alt={t.alt} />
            )}
            <button type="button" aria-label={t.remove} onClick={() => setPhotos((x) => x.filter((y) => y.id !== p.id))}>
              ×
            </button>
          </figure>
        ))}
        {photos.length < max ? (
          <label className="photo-add">
            <input type="file" accept={accept} capture={accept === "image/*" ? "environment" : undefined} multiple={max > 1} onChange={(e) => add(e.target.files)} disabled={busy} />
            <span>{busy ? t.adding : t.add}</span>
          </label>
        ) : null}
      </div>
      <p className="t-small t-muted">
        {t.count(photos.length, min, max)}{hint ? ` · ${hint}` : ""}
      </p>
      {error ? (
        <p className="error" role="alert" style={{ color: "var(--error)", fontSize: 13.5 }}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
