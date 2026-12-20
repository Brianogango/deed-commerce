"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";

import { mockStaffReplyAction, type NewTicketState, raiseTicketAction, replyAction } from "@/app/[lang]/account/support/actions";
import { useLang } from "@/components/LangProvider";
import { texts } from "@/lib/i18n/texts";
import { TOPIC_TEXT } from "@/lib/support-text";


const T = texts({
  en: {
    about: "What's it about?",
    order: "Order (optional)",
    noOrder: "Not about an order",
    subject: "Subject",
    subjectPh: "e.g. My order arrived late",
    body: "Tell us what happened",
    bodyPh: "The more you tell us, the faster we can help.",
    sending: "Sending…",
    send: "Send request",
    note: "Your request goes to the Deed team for its topic. Replies appear here and by SMS.",
    reply: "Reply…",
    replyLabel: "Your reply",
    sendReply: "Send",
  },
  sw: {
    about: "Inahusu nini?",
    order: "Oda (si lazima)",
    noOrder: "Haihusu oda",
    subject: "Kichwa",
    subjectPh: "mf. Oda yangu ilichelewa kufika",
    body: "Tuambie kilichotokea",
    bodyPh: "Ukitueleza zaidi, tunakusaidia haraka zaidi.",
    sending: "Inatuma…",
    send: "Tuma ombi",
    note: "Ombi lako linaenda kwa timu ya Deed ya mada hiyo. Majibu yanaonekana hapa na kwa SMS.",
    reply: "Jibu…",
    replyLabel: "Jibu lako",
    sendReply: "Tuma",
  },
});

/** Raise a support request (A3.10). */
export function NewTicketForm({ orders, topics, repair }: { repair?: boolean; orders: { number: string; label: string }[]; topics: readonly string[] }) {
  const lang = useLang();
  const t = T[lang];
  const topicText = TOPIC_TEXT[lang] as Record<string, string>;
  const [state, action, pending] = useActionState<NewTicketState, FormData>(raiseTicketAction, { errors: {} });
  const v = state.values;
  const e = state.errors;
  return (
    <form action={action} className="stack-4" noValidate>
      {e.form ? (
        <p className="notice notice-error" role="alert">
          {e.form}
        </p>
      ) : null}
      <fieldset className="field">
        <legend style={{ fontWeight: 700, marginBottom: 8 }}>{t.about}</legend>
        <div className="chips" role="radiogroup">
          {topics.map((id) => (
            <label key={id} className="chip chip-radio">
              <input type="radio" name="topic" value={id} defaultChecked={(v?.topic ?? (repair ? "product" : "")) === id} />
              <span>{topicText[id]}</span>
            </label>
          ))}
        </div>
        {e.topic ? <span className="error">{e.topic}</span> : null}
      </fieldset>
      {orders.length ? (
        <div className="field">
          <label htmlFor="orderNumber">{t.order}</label>
          <select id="orderNumber" name="orderNumber" defaultValue={v?.orderNumber ?? ""}>
            <option value="">{t.noOrder}</option>
            {orders.map((o) => (
              <option key={o.number} value={o.number}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="field">
        <label htmlFor="subject">{t.subject}</label>
        <input id="subject" name="subject" maxLength={120} defaultValue={v?.subject ?? (repair ? (lang === "sw" ? "Ombi la ukarabati" : "Repair appointment request") : "")} placeholder={t.subjectPh} aria-invalid={e.subject ? true : undefined} />
        {e.subject ? <span className="error">{e.subject}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="body">{t.body}</label>
        <textarea id="body" name="body" rows={6} maxLength={2000} defaultValue={v?.body} placeholder={t.bodyPh} aria-invalid={e.body ? true : undefined} />
        {e.body ? <span className="error">{e.body}</span> : null}
      </div>
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending}>
        {pending ? t.sending : t.send}
      </button>
      <p className="t-small t-muted">{t.note}</p>
    </form>
  );
}

/** Reply in a ticket's conversation. */
export function ReplyForm({ ticketId }: { ticketId: string }) {
  const t = T[useLang()];
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="reply-form"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await replyAction(ticketId, body);
          setError(r.error ?? null);
          if (!r.error) {
            setBody("");
            router.refresh();
          }
        });
      }}
    >
      <label className="visually-hidden" htmlFor="reply">
        {t.replyLabel}
      </label>
      <textarea id="reply" rows={2} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t.reply} />
      <button type="submit" className="btn btn-secondary" disabled={busy || body.trim().length < 2}>
        {busy ? t.sending : t.sendReply}
      </button>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/** Test sites only: play Deed Support in the ERP helpdesk. */
export function MockSupport({ ticketId }: { ticketId: string }) {
  const [busy, start] = useTransition();
  const router = useRouter();
  const run = (close: boolean) =>
    start(async () => {
      await mockStaffReplyAction(ticketId, close);
      router.refresh();
    });
  return (
    <div className="dev-panel" role="note">
      <strong>Test site: play Deed Support (mock ERP helpdesk)</strong>
      <div className="chips">
        <button type="button" className="chip chip-sm" disabled={busy} onClick={() => run(false)}>
          Support replies
        </button>
        <button type="button" className="chip chip-sm" disabled={busy} onClick={() => run(true)}>
          Close the request
        </button>
      </div>
    </div>
  );
}
