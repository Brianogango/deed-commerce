"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useText } from "@/components/LangProvider";

/**
 * Product gallery (A1.8b, A1.9): arrows, a "1 / 6" counter and labelled
 * thumbnails. Photos swipe on phones with native scroll snap, so they follow
 * the finger 1:1.
 */
export function GalleryViewer({ slides, thumbs, labels, badge, prevIcon, nextIcon, zoomable }: { zoomable?: boolean; slides: ReactNode[]; thumbs: ReactNode[]; labels: string[]; badge?: ReactNode; prevIcon: ReactNode; nextIcon: ReactNode }) {
  const tx = useText({ en: { photo: "Photo {i} of {n}", prev: "Previous photo", next: "Next photo", show: "Show photo {i}" }, sw: { photo: "Picha {i} kati ya {n}", prev: "Picha iliyotangulia", next: "Picha inayofuata", show: "Onyesha picha {i}" } });
  const viewer = useRef<HTMLDialogElement>(null);
  const copy = useText({
    en: { gallery: "Product images", open: "Enlarge", close: "Close", zoom: "Zoom in", fit: "Fit image" },
    sw: { gallery: "Picha za bidhaa", open: "Panua", close: "Funga", zoom: "Kuza", fit: "Punguza" },
  });
  const [zoom, setZoom] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const count = slides.length;

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let t: ReturnType<typeof setTimeout>;
    const onScroll = () => {
      clearTimeout(t);
      t = setTimeout(() => setIndex(Math.max(0, Math.min(count - 1, Math.round(el.scrollLeft / (el.clientWidth || 1))))), 60);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, [count]);

  const go = (i: number) => {
    const el = track.current;
    if (!el) return;
    const next = Math.max(0, Math.min(count - 1, i));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ left: next * el.clientWidth, behavior: reduced ? "auto" : "smooth" });
    setIndex(next);
  };

  return (
    <>
      <div className="gallery-main">
        <div className="gallery-track" ref={track} tabIndex={0} role="region" aria-label={copy.gallery}>
          {slides.map((s, i) => (
            <div key={i} className="gallery-slide" aria-hidden={i !== index} aria-label={`${tx.photo.replace("{i}", String(i + 1)).replace("{n}", String(count))}: ${labels[i]}`} role="group">
              {s}
            </div>
          ))}
        </div>
        {zoomable ? (
          <button className="viewer-open" type="button" onClick={() => viewer.current?.showModal()}>
            {copy.open}
          </button>
        ) : null}
        {badge ? <div className="gallery-badge">{badge}</div> : null}
        {count > 1 ? (
          <>
            <button type="button" className="btn btn-icon gallery-arrow prev" aria-label={tx.prev} onClick={() => go(index - 1)} disabled={index === 0}>
              {prevIcon}
            </button>
            <button type="button" className="btn btn-icon gallery-arrow next" aria-label={tx.next} onClick={() => go(index + 1)} disabled={index === count - 1}>
              {nextIcon}
            </button>
            <span className="gallery-count">
              {index + 1} / {count}
            </span>
          </>
        ) : null}
      </div>
      {zoomable ? (
        <dialog className="photo-viewer" ref={viewer} aria-label={copy.gallery} onClose={() => setZoom(false)}>
          <div className="viewer-actions">
            <button type="button" className="btn" onClick={() => setZoom(!zoom)}>{zoom ? copy.fit : copy.zoom}</button>
            <button type="button" className="btn btn-primary" onClick={() => viewer.current?.close()}>{copy.close}</button>
          </div>
          <div className="viewer-window" key={String(zoom)}>
            <div className={zoom ? "viewer-photo enlarged" : "viewer-photo"}>{slides[index]}</div>
          </div>
        </dialog>
      ) : null}
      {count > 1 ? (
        <ul className="gallery-thumbs">
          {thumbs.map((t, i) => (
            <li key={i}>
              <button type="button" aria-label={`${tx.show.replace("{i}", String(i + 1))}: ${labels[i]}`} aria-current={i === index ? "true" : undefined} onClick={() => go(i)}>
                {t}
                <span className="thumb-label">{labels[i]}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
