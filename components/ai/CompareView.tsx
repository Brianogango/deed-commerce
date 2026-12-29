"use client";

import { shortName } from "./text";
import { type ReactNode, useEffect } from "react";

import type { AiCompare } from "@/lib/ai/assistant";
import type { Lang } from "@/lib/i18n/config";

import { fill, Linked } from "./Linked";
import type { AiText } from "./text";

/** Two products side by side, then hand over to the cart (A1.7, design: “Compare”). */
export default function CompareView({
  c,
  t,
  lang,
  icons,
  whatsapp,
  added,
  adding,
  onAdd,
  onBack,
}: {
  c: AiCompare;
  t: AiText;
  lang: Lang;
  icons: { check: ReactNode; back: ReactNode; comment: ReactNode };
  whatsapp: string;
  added: boolean;
  adding: boolean;
  onAdd: () => void;
  onBack: () => void;
}) {
  // Opening the comparison starts at its title, like a new screen.
  useEffect(() => {
    document.getElementById("ai-compare-title")?.scrollIntoView({ block: "start" });
  }, []);
    return (
      <section className="ai-compare" aria-labelledby="ai-compare-title">
        <div className="ai-bar">
          <button type="button" className="ai-back" onClick={onBack} aria-label={t.backToChat}>
            {icons.back}
            <span>{t.compare}</span>
          </button>
        </div>
        <div className="ai-compare-body">
          <h2 id="ai-compare-title" className="t-h2">
            {fill(t.compareTitle, { a: c.a.name, b: c.b.name })}
          </h2>
          <table className="ai-compare-table">
            <thead>
              <tr>
                <th scope="col">
                  <span className="visually-hidden">{lang === "sw" ? "Sifa" : "Detail"}</span>
                </th>
                <th scope="col">
                  <a href={c.a.href}>{c.a.name}</a>
                </th>
                <th scope="col">
                  <a href={c.b.href}>{c.b.name}</a>
                </th>
              </tr>
            </thead>
            <tbody>
              {c.rows.map((r) => (
                <tr key={r.label} className={r.a !== r.b ? "is-diff" : undefined}>
                  <th scope="row">{r.label}</th>
                  <td>{r.a}</td>
                  <td>{r.b}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {c.note ? (
            <p className="ai-bubble ai-bubble-deed">
              <Linked text={c.note} cards={[c.a, c.b]} />
            </p>
          ) : null}
          <p className="ai-help">
            {icons.comment}
            <span>
              {t.notSure}{" "}
              <a href={whatsapp}>
                <strong>{t.chatSupport}</strong>
              </a>{" "}
              {t.onWhatsApp}
            </span>
          </p>
        </div>
        <div className="ai-compare-actions">
          <a className="ai-other" href={c.b.href}>
            {fill(t.open, { n: c.b.name })}
          </a>
          {added ? (
            <a className="btn btn-primary btn-lg" href="/cart">
              {icons.check} {t.viewCart}
            </a>
          ) : (
            <button type="button" className="btn btn-primary btn-lg" disabled={adding} aria-busy={adding} onClick={onAdd}>
              {fill(t.addPrice, { n: shortName(c.a.name), p: c.a.price.toLocaleString("en-KE") })}
            </button>
          )}
        </div>
      </section>
    );
}
