"use client";

import { type ReactNode, useActionState, useState } from "react";

import { type ReviewFormState, submitReviewAction } from "@/app/[lang]/account/reviews/actions";
import { useLang } from "@/components/LangProvider";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: {
    words: ["", "Poor", "Fair", "Good", "Very good", "Excellent"],
    rating: "Your rating",
    stars: (n: number) => `${n} ${n === 1 ? "star" : "stars"}`,
    title: "Title",
    titlePh: "e.g. Battery lasts a full working day",
    body: "Your review",
    bodyPh: "What do you use it for? How has it been so far?",
    count: (n: number) => `${n} / 1500 · no phone numbers or links`,
    sending: "Sending…",
    send: "Send review",
    note: "Reviews show your first name and initial, and a “Verified buyer” mark. We check each one before it appears; we don't edit what you say or remove fair criticism.",
  },
  sw: {
    words: ["", "Mbaya", "Wastani", "Nzuri", "Nzuri sana", "Bora kabisa"],
    rating: "Alama yako",
    stars: (n: number) => `Nyota ${n}`,
    title: "Kichwa",
    titlePh: "mf. Betri inadumu siku nzima ya kazi",
    body: "Maoni yako",
    bodyPh: "Unaitumia kwa kazi gani? Imekuwaje hadi sasa?",
    count: (n: number) => `${n} / 1500 · bila namba za simu wala viungo`,
    sending: "Inatuma…",
    send: "Tuma maoni",
    note: "Maoni yanaonyesha jina lako la kwanza na herufi ya kwanza ya jina la pili, pamoja na alama ya “Mnunuzi aliyethibitishwa”. Tunakagua kila moja kabla halijaonekana; hatubadilishi unachosema wala kuondoa ukosoaji wa haki.",
  },
});

/** Write a verified-buyer review (§12): stars, a title and a few lines. It shows once moderated. */
export function ReviewForm({ itemId, icons }: { itemId: string; icons: { star: ReactNode; empty: ReactNode } }) {
  const t = T[useLang()];
  const WORDS = t.words;
  const [state, action, pending] = useActionState<ReviewFormState, FormData>(submitReviewAction, { errors: {} });
  const v = state.values;
  const [rating, setRating] = useState(v?.rating ?? 0);
  const [hover, setHover] = useState(0);
  const [title, setTitle] = useState(v?.title ?? "");
  const [body, setBody] = useState(v?.body ?? "");
  // An error stays only until its field is changed: "Choose 1 to 5 stars" under five chosen stars reads as a fault.
  const [seen, setSeen] = useState(state);
  const [fixed, setFixed] = useState<{ rating?: boolean; title?: boolean; body?: boolean }>({});
  if (seen !== state) {
    setSeen(state);
    setFixed({});
  }
  const e = { ...state.errors, ...(fixed.rating ? { rating: undefined } : {}), ...(fixed.title ? { title: undefined } : {}), ...(fixed.body ? { body: undefined } : {}) };
  const shown = hover || rating;
  return (
    <form action={action} className="stack-3" noValidate>
      <input type="hidden" name="item" value={itemId} />
      {e.form ? (
        <p className="notice notice-error" role="alert">
          {e.form}
        </p>
      ) : null}
      <fieldset className="field star-field" aria-describedby={e.rating ? "err-rating" : undefined}>
        <legend>{t.rating}</legend>
        <div className="star-pick" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={n <= shown ? "is-on" : ""} onMouseEnter={() => setHover(n)}>
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => { setRating(n); setFixed((f) => ({ ...f, rating: true })); }} />
              <span aria-hidden="true">{n <= shown ? icons.star : icons.empty}</span>
              <span className="visually-hidden">
                {t.stars(n)}
              </span>
            </label>
          ))}
          <span className="t-small t-muted star-word" aria-live="polite">
            {WORDS[shown]}
          </span>
        </div>
        {e.rating ? (
          <span className="error" id="err-rating">
            {e.rating}
          </span>
        ) : null}
      </fieldset>
      <div className="field">
        <label htmlFor="title">{t.title}</label>
        <input id="title" name="title" value={title} onChange={(x) => { setTitle(x.target.value); setFixed((f) => ({ ...f, title: true })); }} maxLength={80} placeholder={t.titlePh} aria-invalid={e.title ? true : undefined} />
        {e.title ? <span className="error">{e.title}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="body">{t.body}</label>
        <textarea id="body" name="body" value={body} onChange={(x) => { setBody(x.target.value); setFixed((f) => ({ ...f, body: true })); }} rows={6} maxLength={1500} placeholder={t.bodyPh} aria-invalid={e.body ? true : undefined} />
        <span className="t-small t-muted">{t.count(body.trim().length)}</span>
        {e.body ? <span className="error">{e.body}</span> : null}
      </div>
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending} aria-busy={pending}>
        {pending ? t.sending : t.send}
      </button>
      <p className="t-small t-muted">{t.note}</p>
    </form>
  );
}
