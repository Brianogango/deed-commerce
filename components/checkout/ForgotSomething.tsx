"use client";

import { type ReactNode, useEffect, useState, useTransition } from "react";

import { checkoutAddAction } from "@/app/[lang]/checkout/actions";

export interface Suggestion {
  id: string;
  name: string;
  price: number;
  href: string;
  image: ReactNode;
}

interface Found {
  id: string;
  name: string;
  href: string;
  price: number;
  image?: string;
  note: string;
  addable: boolean;
}

interface Props {
  /** Shown twice (phones at the top, the summary beside the form): keeps ids unique. */
  id: string;
  suggestions: Suggestion[];
  /** Products already in the order: search shows them, but not as "Add". */
  inOrder: string[];
  icons: { plus: ReactNode; check: ReactNode; search: ReactNode };
  t: { forgot: string; forgotSub: string; goesWith: string; searchAdd: string; searchLabel: string; noMatch: string; add: string; adding: string; added: string; addName: string; choose: string };
}

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

/**
 * "Forgot something?" in checkout: what goes with the order (from the ERP's
 * add-ons and the setup rules), and a search of the whole store. "Add" puts the
 * item in the cart and the order above re-renders with it; the customer never
 * leaves checkout, so nothing typed in the form is lost. Items that need a choice
 * first (a model with several units or configurations) open their page instead.
 */
export function ForgotSomething({ id, suggestions, inOrder, icons, t }: Props) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Found[] | null>(null);
  const [state, setState] = useState<Record<string, "adding" | "added" | string>>({});
  const [, start] = useTransition();

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) {
      setFound(null);
      return;
    }
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search/suggest?q=${encodeURIComponent(query)}`, { signal: ctl.signal });
        if (r.ok) setFound(((await r.json()) as { products: Found[] }).products);
      } catch {
        /* typing on; the next query retries */
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [q]);

  const add = (id: string) => {
    setState((s) => ({ ...s, [id]: "adding" }));
    start(async () => {
      const r = await checkoutAddAction(id);
      setState((s) => ({ ...s, [id]: r.ok ? "added" : (r.message ?? "") }));
    });
  };

  const button = (id: string, name: string) => {
    const s = state[id];
    const added = s === "added" || inOrder.includes(id);
    return (
      <button type="button" className={`add-chip${added ? " is-added" : ""}`} onClick={() => add(id)} disabled={s === "adding" || added} aria-label={added ? `${t.added}: ${name}` : t.addName.replace("{name}", name)}>
        {added ? icons.check : icons.plus}
        <span>{s === "adding" ? t.adding : added ? t.added : t.add}</span>
      </button>
    );
  };
  const error = (id: string) => (state[id] && !["adding", "added"].includes(state[id]!) ? <span className="error">{state[id]}</span> : null);

  return (
    <section className="forgot" aria-labelledby={`${id}-forgot`}>
      <div className="forgot-head">
        <h2 id={`${id}-forgot`} className="t-h4">
          {t.forgot}
        </h2>
        <p className="t-small t-muted">{t.forgotSub}</p>
      </div>
      <div className="forgot-search">
        {icons.search}
        <label htmlFor={`${id}-forgot-q`} className="visually-hidden">
          {t.searchLabel}
        </label>
        <input id={`${id}-forgot-q`} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.searchAdd} autoComplete="off" enterKeyHint="search" onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} />
      </div>
      {found ? (
        found.length ? (
          <ul className="forgot-list" aria-live="polite">
            {found.map((p) => (
              <li key={p.id} className="forgot-item">
                <a href={p.href} className="mini-well" tabIndex={-1} aria-hidden="true">
                  {p.image ? <img src={p.image} alt="" loading="lazy" /> : null}
                </a>
                <span className="forgot-text">
                  <a href={p.href}>{p.name}</a>
                  <span className="t-small t-muted">
                    KES {KES.format(p.price)} · {p.note}
                  </span>
                  {error(p.id)}
                </span>
                {p.addable ? (
                  button(p.id, p.name)
                ) : (
                  <a href={p.href} className="add-chip">
                    <span>{t.choose}</span>
                  </a>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="t-small t-muted" role="status">
            {t.noMatch}
          </p>
        )
      ) : suggestions.length ? (
        <>
          <p className="field-legend">{t.goesWith}</p>
          <ul className="forgot-list">
            {suggestions.map((p) => (
              <li key={p.id} className="forgot-item">
                <a href={p.href} className="mini-well" tabIndex={-1} aria-hidden="true">
                  {p.image}
                </a>
                <span className="forgot-text">
                  <a href={p.href}>{p.name}</a>
                  <span className="t-small t-muted">KES {KES.format(p.price)}</span>
                  {error(p.id)}
                </span>
                {button(p.id, p.name)}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
