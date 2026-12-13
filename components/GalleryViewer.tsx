"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useText } from "@/components/LangProvider";

/**
 * Product gallery (A1.8b, A1.9): arrows, a "1 / 6" counter and labelled
 * thumbnails. Photos swipe on phones with native scroll snap, so they follow
 * the finger 1:1.
 */
export function GalleryViewer({ slides, thumbs, labels, badge, prevIcon, nextIcon }: { slides: ReactNode[]; thumbs: ReactNode[]; labels: string[]; badge?: ReactNode; prevIcon: ReactNode; nextIcon: ReactNode }) {
  const tx = useText({ en: { photo: "Photo {i} of {n}", prev: "Previous photo", next: "Next photo", show: "Show photo {i}" }, sw: { photo: "Picha {i} kati ya {n}", prev: "Picha iliyotangulia", next: "Picha inayofuata", show: "Onyesha picha {i}" } });
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const count = slides.length;

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let t: ReturnType<typeof setTimeout>;
    const onScroll = () => {
      clearTimeout(t);
      t = setTimeout(() => setIndex(Math.round(el.scrollLeft / el.clientWidth)), 60);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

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
        <div className="gallery-track" ref={track} tabIndex={0} role="region" aria-label="Photos">
          {slides.map((s, i) => (
            <div key={i} className="gallery-slide" aria-hidden={i !== index} aria-label={`${tx.photo.replace("{i}", String(i + 1)).replace("{n}", String(count))}: ${labels[i]}`} role="group">
              {s}
            </div>
          ))}
        </div>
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
