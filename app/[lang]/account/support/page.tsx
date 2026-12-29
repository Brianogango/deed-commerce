import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { EmptyState } from "@/components/EmptyState";
import { MockSupport, ReplyForm } from "@/components/support/SupportForms";
import { requirePhoneSession } from "@/lib/auth/session";
import { isMockMode } from "@/lib/erp/client";
import type { TicketState } from "@/lib/erp/support";
import { formatDateTime, formatShortDate } from "@/lib/format";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { myTicket, myTickets } from "@/lib/support";
import { TOPIC_TEXT } from "@/lib/support-text";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Support",
    newRequest: "New request",
    sent: "Sent. We'll reply here and by SMS, usually within one working day.",
    none: "No support requests yet. If something isn't right, tell us and the right Deed team will answer.",
    states: { open: "Waiting for Deed", answered: "Answered", closed: "Closed" } as Record<TicketState, string>,
    opened: (d: string) => `opened ${d}`,
    order: (n: string) => `Order ${n}`,
    you: "You",
    closed: "This request is closed. Start a new one if you still need help.",
    pick: "Choose a request to read the conversation.",
    verify: "Confirm a past order to see support requests made with this number.",
    confirm: "Confirm a past order",
    unavailable: "We can't load your requests right now. Try again shortly, or call us.",
    help: "Quick answers in the",
    helpLink: "help centre",
  },
  sw: {
    title: "Msaada",
    newRequest: "Ombi jipya",
    sent: "Imetumwa. Tutakujibu hapa na kwa SMS, kwa kawaida ndani ya siku moja ya kazi.",
    none: "Bado huna maombi ya msaada. Kama kuna jambo haliko sawa, tuambie na timu sahihi ya Deed itakujibu.",
    states: { open: "Inasubiri Deed", answered: "Imejibiwa", closed: "Imefungwa" } as Record<TicketState, string>,
    opened: (d: string) => `lilifunguliwa ${d}`,
    order: (n: string) => `Oda ${n}`,
    you: "Wewe",
    closed: "Ombi hili limefungwa. Anza jipya ikiwa bado unahitaji msaada.",
    pick: "Chagua ombi kusoma mazungumzo.",
    verify: "Thibitisha oda ya zamani ili kuona maombi ya msaada yaliyofanywa kwa namba hii.",
    confirm: "Thibitisha oda ya zamani",
    unavailable: "Hatuwezi kupakia maombi yako kwa sasa. Jaribu tena baada ya muda mfupi, au utupigie simu.",
    help: "Majibu ya haraka kwenye",
    helpLink: "kituo cha msaada",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/support">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/** Support (A3.10): requests and their conversation, read from the ERP helpdesk. */
export default async function SupportPage({ params, searchParams }: PageProps<"/[lang]/account/support">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const topics = TOPIC_TEXT[lang] as Record<string, string>;
  const session = await requirePhoneSession("/account/support");
  const c = session.customer;
  const sp = await searchParams;
  const tickets = session.fullAccess ? await myTickets(c.phone).catch(() => null) : [];
  const selectedId = typeof sp.t === "string" ? sp.t : tickets?.[0]?.ticketId;
  const ticket = selectedId && session.fullAccess ? await myTicket(c.phone, selectedId).catch(() => null) : null;
  const mock = isMockMode() && process.env.SITE_ENV !== "production";
  return (
    <div className="container">
      <AccountHeader name={c.firstName} since={c.createdAt} current="/account/support" />
      <div className="section-head" style={{ marginBottom: 12 }}>
        <h2 className="t-h2">{t.title}</h2>
        {session.fullAccess ? (
          <Link href="/account/support/new" className="btn btn-secondary">
            {t.newRequest}
          </Link>
        ) : null}
      </div>
      {!session.fullAccess ? (
        <p className="notice notice-warning">
          {t.verify} <Link href="/account/verify?next=/account/support">{t.confirm}</Link>
        </p>
      ) : null}
      {sp.sent ? (
        <p className="notice notice-success" role="status" style={{ marginBottom: 14 }}>
          {t.sent}
        </p>
      ) : null}
      {tickets === null ? <p className="notice notice-warning">{t.unavailable}</p> : null}
      {tickets && !tickets.length && session.fullAccess ? <EmptyState icon="headset">{t.none}</EmptyState> : null}
      {tickets?.length ? (
        <div className={`support${typeof sp.t === "string" ? " has-selected" : ""}`}>
          <ul className="card support-list">
            {tickets.map((x) => (
              <li key={x.ticketId}>
                <Link href={`/account/support?t=${encodeURIComponent(x.ticketId)}`} scroll={false} aria-current={x.ticketId === ticket?.ticketId ? "true" : undefined}>
                  <strong>
                    {x.number} · {topics[x.topic]}
                  </strong>
                  <span className="t-small t-muted">{x.subject}</span>
                  <span className={`status-chip ${x.state === "answered" ? "tone-info" : x.state === "closed" ? "tone-muted" : "tone-warning"}`}>{t.states[x.state]}</span>
                </Link>
              </li>
            ))}
          </ul>
          {ticket ? (
            <section className="card support-thread" aria-label={`${ticket.number} · ${ticket.subject}`}>
              <h3 className="t-h3">
                {ticket.number} · {ticket.subject}
              </h3>
              <p className="t-small t-muted">
                {ticket.orderNumber ? `${t.order(ticket.orderNumber)} · ` : ""}
                {t.opened(formatShortDate(ticket.openedAt, lang))}
              </p>
              <ol className="bubbles">
                {ticket.messages.map((m, i) => (
                  <li key={i} className={m.from === "customer" ? "bubble bubble-me" : "bubble"}>
                    <strong>{m.from === "customer" ? t.you : (m.author ?? "Deed Support")}</strong>
                    <p>{m.body}</p>
                    <time className="t-small" dateTime={m.at}>
                      {formatDateTime(m.at, lang)}
                    </time>
                  </li>
                ))}
              </ol>
              {ticket.state === "closed" ? <p className="t-small t-muted">{t.closed}</p> : <ReplyForm ticketId={ticket.ticketId} />}
              {mock && ticket.state !== "closed" ? <MockSupport ticketId={ticket.ticketId} /> : null}
            </section>
          ) : (
            <p className="card support-thread t-body2">{t.pick}</p>
          )}
        </div>
      ) : null}
      <p className="t-small t-muted" style={{ marginTop: 14 }}>
        {t.help} <Link href="/help">{t.helpLink}</Link>.
      </p>
    </div>
  );
}
