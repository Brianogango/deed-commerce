"use client";

import { shortName } from "./text";
import Link from "@/components/StoreLink";
import { type FormEvent, lazy, type ReactNode, Suspense, useEffect, useRef, useState, useTransition } from "react";

import { useLang } from "@/components/LangProvider";
import type { AiCard, AiReply } from "@/lib/ai/assistant";
import { fill, Linked } from "./Linked";
import type { AiText } from "./text";

// The side-by-side view loads when the customer first opens it.
const CompareView = lazy(() => import("./CompareView"));

type Entry = { from: "you"; text: string } | { from: "deed"; reply: AiReply } | { from: "notice"; text: string };
interface Saved {
  entries: Entry[];
  state?: string;
  sample?: boolean;
}

const KEY = "deed-ai-chat";
const load = (): Saved | null => {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
};
const save = (s: Saved) => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode: the chat just won't survive a reload */
  }
};

const kes = (n: number) => `KES ${n.toLocaleString("en-KE")}`;

function Thumb({ card }: { card: AiCard }) {
  return <span className="ai-thumb">{card.image ? <img src={card.image.url} alt="" width={64} height={51} loading="lazy" decoding="async" /> : null}</span>;
}

export function AssistantChat({
  initialQuery,
  whatsapp,
  mode,
  icons,
  t,
}: {
  t: AiText;
  initialQuery?: string;
  whatsapp: string;
  mode: "claude" | "sample" | "off";
  icons: { cart: ReactNode; check: ReactNode; back: ReactNode; comment: ReactNode; headset: ReactNode; whatsapp: ReactNode };
}) {
  const lang = useLang();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [state, setState] = useState<string | undefined>();
  const [sample, setSample] = useState(mode === "sample");
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [compareAt, setCompareAt] = useState<number | null>(null);
  const [person, setPerson] = useState<null | "ask" | "sending" | "signin" | { number: string; href: string } | { error: string }>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [adding, startAdd] = useTransition();
  const end = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const started = useRef(false);

  const persist = (e: Entry[], s?: string) => save({ entries: e, state: s, sample });

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const saved = load();
    if (saved?.entries.length) {
      setEntries(saved.entries);
      setState(saved.state);
      if (saved.sample !== undefined) setSample(saved.sample);
    }
    if (initialQuery) void send(initialQuery, saved?.entries ?? [], saved?.state);
  }, []);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [entries, busy, person]);

  async function send(text: string, base = entries, baseState = state) {
    const message = text.trim().slice(0, 500);
    if (!message || busy) return;
    const next: Entry[] = [...base, { from: "you", text: message }];
    setEntries(next);
    setInput("");
    setBusy(true);
    setCompareAt(null);
    try {
      const res = await fetch("/api/ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, state: baseState, lang }) });
      const data = (await res.json().catch(() => ({}))) as { reply?: AiReply; state?: string; sample?: boolean; error?: string };
      if (res.ok && data.reply) {
        const after: Entry[] = [...next, { from: "deed", reply: data.reply }];
        setEntries(after);
        setState(data.state);
        setSample(Boolean(data.sample));
        if (data.reply.offerPerson) setPerson((p) => p ?? "ask");
        persist(after, data.state);
      } else {
        const notice = data.error === "rate_limited" ? t.rateLimited : data.error === "too_long" ? t.tooLong : data.error === "unavailable" ? t.unavailable : t.error;
        const after: Entry[] = [...next, { from: "notice", text: notice }];
        setEntries(after);
        persist(after, baseState);
        if (data.error === "too_long" || data.error === "unavailable") setPerson((p) => p ?? "ask");
      }
    } catch {
      setEntries([...next, { from: "notice", text: t.error }]);
    } finally {
      setBusy(false);
      field.current?.focus();
    }
  }

  const add = (c: AiCard) =>
    startAdd(async () => {
      const r = (await fetch("/api/ai/cart", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productId: c.id }) })
        .then((res) => res.json())
        .catch(() => ({ status: "error" }))) as { status: string; count?: number; message?: string };
      if (r.status === "added") {
        setAdded(c.name);
        window.dispatchEvent(new CustomEvent("deed:cart", { detail: { count: r.count, quiet: true } }));
      } else setEntries((e) => [...e, { from: "notice", text: r.message ?? t.error }]);
    });

  async function handOff() {
    setPerson("sending");
    try {
      const res = await fetch("/api/ai/handoff", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ state }) });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; signIn?: boolean; number?: string; href?: string; error?: string };
      if (data.signIn) setPerson("signin");
      else if (data.ok) setPerson({ number: data.number ?? "", href: data.href ?? "/account/support" });
      else setPerson({ error: data.error ?? t.error });
    } catch {
      setPerson({ error: t.error });
    }
  }

  const restart = () => {
    setEntries([]);
    setState(undefined);
    setPerson(null);
    setAdded(null);
    setCompareAt(null);
    persist([], undefined);
    field.current?.focus();
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(input);
  };

  const lastDeed = [...entries].reverse().find((e): e is Extract<Entry, { from: "deed" }> => e.from === "deed");
  const compareEntry = compareAt !== null ? entries[compareAt] : undefined;
  const compare = compareEntry?.from === "deed" ? compareEntry.reply.compare : undefined;

  if (compare)
    return (
      <Suspense fallback={<p className="ai-notice-wait" aria-busy="true" />}>
        <CompareView
        c={compare}
        t={t}
        lang={lang}
        icons={icons}
        whatsapp={whatsapp}
        added={added === compare.a.name}
        adding={adding || !compare.a.orderable}
        onAdd={() => add(compare.a)}
        onBack={() => setCompareAt(null)}
        />
      </Suspense>
    );

  return (
    <section className="ai-chat" aria-label="Ask Deed">
      <div className="ai-log" role="log" aria-live="polite" aria-busy={busy}>
        {sample ? <p className="ai-sample">{t.sample}</p> : null}
        {!entries.length ? (
          <div className="ai-intro">
            <p className="ai-bubble ai-bubble-deed">{t.intro}</p>
            {mode !== "off" ? (
              <div className="ai-chips">
                {t.starters.map((s) => (
                  <button key={s} type="button" className="chip" onClick={() => void send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            ) : (
              <p className="ai-bubble ai-bubble-deed">{t.unavailable}</p>
            )}
          </div>
        ) : null}
        {entries.map((e, i) =>
          e.from === "you" ? (
            <p key={i} className="ai-bubble ai-bubble-you">
              <span className="visually-hidden">{t.you}: </span>
              {e.text}
            </p>
          ) : e.from === "notice" ? (
            <p key={i} className="ai-notice" role="status">
              {e.text}
            </p>
          ) : (
            <div key={i} className="ai-turn">
              <p className="ai-bubble ai-bubble-deed">
                <span className="visually-hidden">{t.deed}: </span>
                <Linked text={e.reply.message} cards={[...e.reply.products, ...(e.reply.compare ? [e.reply.compare.a, e.reply.compare.b] : [])]} />
              </p>
              {e.reply.products.length ? (
                <ul className="ai-products">
                  {e.reply.products.map((c) => (
                    <li key={c.id}>
                      <Link href={c.href} prefetch={false} className="ai-product">
                        <Thumb card={c} />
                        <span className="ai-product-text">
                          <strong>{c.name}</strong>
                          <span className="ai-product-specs">
                            {c.specs}
                            {c.badge ? <span className={`ai-badge ai-badge-${c.badgeTone}`}>{c.badge}</span> : null}
                          </span>
                          <span className={`ai-avail${c.orderable ? "" : " is-out"}`}>{c.availability}</span>
                        </span>
                        <span className="ai-price">
                          {kes(c.price)}
                          {c.was ? <s>{c.was.toLocaleString("en-KE")}</s> : null}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
              {e === lastDeed ? (
                <div className="ai-chips">
                  {e.reply.compare ? (
                    <button type="button" className="chip is-selected" onClick={() => setCompareAt(i)}>
                      {t.compare}
                    </button>
                  ) : null}
                  {e.reply.products[0] && e.reply.products[0].orderable ? (
                    added === e.reply.products[0].name ? (
                      <a className="chip" href="/cart">
                        {icons.check} {fill(t.added, { n: e.reply.products[0].name })}
                      </a>
                    ) : (
                      <button type="button" className="chip" disabled={adding} aria-busy={adding} onClick={() => add(e.reply.products[0]!)}>
                        {icons.cart} {fill(t.addTo, { n: shortName(e.reply.products[0].name) })}
                      </button>
                    )
                  ) : null}
                  {e.reply.suggestions.map((s) => (
                    <button key={s} type="button" className="chip" disabled={busy} aria-busy={busy} onClick={() => void send(s)}>
                      {s}
                    </button>
                  ))}
                  {!person ? (
                    <button type="button" className="chip" onClick={() => setPerson("ask")}>
                      {icons.headset} {t.person}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ),
        )}
        {busy ? (
          <p className="ai-bubble ai-bubble-deed ai-typing" role="status">
            <span className="ai-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className="visually-hidden">{t.thinking}</span>
          </p>
        ) : null}
        {person ? (
          <div className="ai-person" role="region" aria-label={t.person}>
            {person === "ask" || person === "sending" ? (
              <>
                <strong>{t.personTitle}</strong>
                <p>{t.personText}</p>
                <button type="button" className="btn btn-secondary btn-sm" disabled={person === "sending"} onClick={() => void handOff()}>
                  {person === "sending" ? t.personSending : t.personSend}
                </button>
              </>
            ) : person === "signin" ? (
              <>
                <strong>{t.personTitle}</strong>
                <p>{t.personSignInText}</p>
                <a className="btn btn-secondary btn-sm" href="/sign-in?next=%2Fai">
                  {t.personSignIn}
                </a>
              </>
            ) : "number" in person ? (
              <>
                <p role="status">{fill(t.personDone, { n: person.number })}</p>
                <a href={person.href}>
                  <strong>{t.personTrack}</strong>
                </a>
              </>
            ) : (
              <p role="alert">{person.error}</p>
            )}
            <a className="ai-wa" href={whatsapp}>
              {icons.whatsapp} {t.orWhatsApp}
            </a>
          </div>
        ) : null}
        <div ref={end} />
      </div>

      <form className="ai-composer" onSubmit={onSubmit}>
        <label htmlFor="ai-input" className="visually-hidden">
          {t.label}
        </label>
        <input
          id="ai-input"
          ref={field}
          className="input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t.placeholder}
          maxLength={500}
          autoComplete="off"
          enterKeyHint="send"
          disabled={mode === "off"}
        />
        <button type="submit" className="btn btn-secondary" disabled={busy || !input.trim() || mode === "off"} aria-busy={busy}>
          {t.send}
        </button>
      </form>
      <p className="ai-foot">
        {t.note} <a href="/privacy#assistant">{t.privacy}</a>
        {entries.length ? (
          <>
            {" · "}
            <button type="button" className="link-btn" onClick={restart}>
              {t.newChat}
            </button>
          </>
        ) : null}
      </p>
    </section>
  );
}
