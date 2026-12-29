import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { EmptyState } from "@/components/EmptyState";
import { DepositButton } from "@/components/financing/DepositButton";
import { Icon } from "@/components/Icon";
import { requirePhoneSession, sinceSignIn } from "@/lib/auth/session";
import { maskPhone } from "@/lib/auth/tokens";
import { isMockMode } from "@/lib/erp/client";
import type { FinancingState } from "@/lib/erp/financing";
import { myFinancing } from "@/lib/financing";
import { formatWeekdayTime, KES_NUMBER } from "@/lib/format";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

import { mockDepositAction, mockSettleAction } from "./actions";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Pay later",
    none: "No pay-later applications. At checkout, Pay later appears when a licensed financing partner accepts your order.",
    others: "Other applications",
    terms: (partner: string, pct: number, months: number) => `with ${partner} · ${pct}% deposit · ${months} months`,
    withPartner: (partner: string) => `with ${partner}`,
    sent: (partner: string) => `Application sent to ${partner}`,
    approved: (partner: string) => `Approved by ${partner}`,
    deciding: (partner: string) => `${partner} is deciding`,
    decidingNote: "Usually within a few minutes. We hold your items meanwhile.",
    declined: (partner: string) => `${partner} didn't approve this application`,
    declinedNote: "Nothing was charged and the items were released. You can still buy them by M-Pesa or card.",
    ended: "This application has ended; the items were released.",
    deposit: (kes: string) => `Deposit KES ${kes}`,
    depositLater: "Deposit",
    depositSetLater: (partner: string) => `Set by ${partner} when they approve`,
    depositWaiting: "Waiting for your M-Pesa",
    depositPrompt: "Check your phone for the M-Pesa prompt",
    depositPaid: "Paid",
    settle: (partner: string) => `${partner} pays Deed; we prepare your order`,
    settled: "Done. We're preparing your order.",
    note: (partner: string) => `Repayments are to ${partner} under their terms. Deed releases your order only after ${partner} confirms payment to Deed (settlement). Deed doesn't lend.`,
    pay: (kes: string) => `Pay deposit · KES ${kes}`,
    sending: "Sending the prompt…",
    sentText: (phone: string) => `We've sent the M-Pesa prompt to ${phone}. Enter your PIN to pay the deposit.`,
    viewOrder: (n: string) => `View order ${n}`,
    shopAgain: "Back to the shop",
    unavailable: "We can't reach the partner's status right now. Try again shortly.",
  },
  sw: {
    title: "Lipa baadaye",
    none: "Hakuna maombi ya kulipa baadaye. Wakati wa kulipa, Lipa baadaye inaonekana mshirika wa fedha mwenye leseni akikubali oda yako.",
    others: "Maombi mengine",
    terms: (partner: string, pct: number, months: number) => `kupitia ${partner} · amana ${pct}% · miezi ${months}`,
    withPartner: (partner: string) => `kupitia ${partner}`,
    sent: (partner: string) => `Ombi limetumwa kwa ${partner}`,
    approved: (partner: string) => `Limeidhinishwa na ${partner}`,
    deciding: (partner: string) => `${partner} anaamua`,
    decidingNote: "Kwa kawaida ndani ya dakika chache. Tunakushikilia bidhaa wakati huo.",
    declined: (partner: string) => `${partner} hakuidhinisha ombi hili`,
    declinedNote: "Hukutozwa chochote na bidhaa zimeachiliwa. Bado unaweza kuzinunua kwa M-Pesa au kadi.",
    ended: "Ombi hili limeisha; bidhaa zimeachiliwa.",
    deposit: (kes: string) => `Amana KES ${kes}`,
    depositLater: "Amana",
    depositSetLater: (partner: string) => `Itawekwa na ${partner} akiidhinisha`,
    depositWaiting: "Inasubiri M-Pesa yako",
    depositPrompt: "Angalia simu yako kwa ombi la M-Pesa",
    depositPaid: "Imelipwa",
    settle: (partner: string) => `${partner} anailipa Deed; tunaandaa oda yako`,
    settled: "Imekamilika. Tunaandaa oda yako.",
    note: (partner: string) => `Marejesho ni kwa ${partner} chini ya masharti yao. Deed inatoa oda yako tu baada ya ${partner} kuthibitisha malipo kwa Deed. Deed haikopeshi.`,
    pay: (kes: string) => `Lipa amana · KES ${kes}`,
    sending: "Inatuma ombi…",
    sentText: (phone: string) => `Tumetuma ombi la M-Pesa kwa ${phone}. Weka PIN yako kulipa amana.`,
    viewOrder: (n: string) => `Angalia oda ${n}`,
    shopAgain: "Rudi dukani",
    unavailable: "Hatuwezi kupata hali kutoka kwa mshirika sasa hivi. Jaribu tena baada ya muda mfupi.",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/financing">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

const AFTER_APPROVAL: FinancingState[] = ["approved", "deposit_paid", "settled"];

/**
 * Pay later status (A3.8): an application made with a licensed financing
 * partner. Deed shows the partner's name and the deposit and term the partner
 * set; it states no credit terms of its own and releases the order only after
 * the partner's settlement.
 */
export default async function FinancingPage({ params, searchParams }: PageProps<"/[lang]/account/financing">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const session = await requirePhoneSession("/account/financing");
  const apps = await myFinancing(session.customerId, sinceSignIn(session));
  const want = (await searchParams).order;
  const app = apps.find((a) => a.orderNumber === want) ?? apps[0];
  const mock = isMockMode() && process.env.SITE_ENV !== "production";
  const c = session.customer;

  const at = (s: FinancingState) => app?.status?.history.find((h) => h.state === s)?.at;
  const state = app?.status?.state;
  const approved = state ? AFTER_APPROVAL.includes(state) : false;
  const ended = state === "cancelled" || state === "expired";
  const depositPaid = state === "deposit_paid" || state === "settled";
  const canPay = state === "approved" && !app?.depositWaiting && app?.orderState === "AWAITING_PAYMENT";
  const deposit = app?.status?.depositAmount;

  return (
    <div className="container account-page">
      <AccountHeader name={c.firstName} since={c.createdAt} current="/account/financing" />
      <section className="fin-page" aria-labelledby="fin-title">
        <h2 id="fin-title" className="t-h2">
          {t.title}
        </h2>
        {!app ? (
          <EmptyState icon="wallet" compact>{t.none}</EmptyState>
        ) : (
          <>
            <div className="card fin-card">
              <strong>
                {app.item} · KES {KES_NUMBER.format(app.total)}
              </strong>
              <span className="t-small t-muted">{approved && deposit !== undefined && app.status?.months ? t.terms(app.partnerName, Math.round((deposit / app.total) * 100), app.status.months) : t.withPartner(app.partnerName)}</span>
            </div>
            {!app.status ? <p className="notice notice-warning">{t.unavailable}</p> : null}
            {state === "declined" ? (
              <div className="notice notice-info fin-ended">
                <strong>{t.declined(app.partnerName)}</strong>
                <span>{t.declinedNote}</span>
              </div>
            ) : ended ? (
              <p className="notice notice-info">{t.ended}</p>
            ) : (
              <ol className="status-steps fin-steps">
                <li className="is-done">
                  <span className="status-dot">
                    <Icon name="check" />
                  </span>
                  <span>
                    <strong>{t.sent(app.partnerName)}</strong>
                    <span className="t-small t-muted">{formatWeekdayTime(app.createdAt, lang)}</span>
                  </span>
                </li>
                <li className={approved ? "is-done" : "is-now"}>
                  <span className="status-dot">{approved ? <Icon name="check" /> : 2}</span>
                  <span>
                    <strong>{approved ? t.approved(app.partnerName) : t.deciding(app.partnerName)}</strong>
                    <span className="t-small t-muted">{approved && at("approved") ? formatWeekdayTime(at("approved")!, lang) : t.decidingNote}</span>
                  </span>
                </li>
                <li className={depositPaid ? "is-done" : approved ? "is-now" : ""}>
                  <span className="status-dot">{depositPaid ? <Icon name="check" /> : 3}</span>
                  <span>
                    <strong>{deposit !== undefined ? t.deposit(KES_NUMBER.format(deposit)) : t.depositLater}</strong>
                    <span className="t-small t-muted">{depositPaid ? t.depositPaid : !approved ? t.depositSetLater(app.partnerName) : app.depositWaiting ? t.depositPrompt : t.depositWaiting}</span>
                  </span>
                </li>
                <li className={state === "settled" ? "is-done" : depositPaid ? "is-now" : ""}>
                  <span className="status-dot">{state === "settled" ? <Icon name="check" /> : 4}</span>
                  <span>
                    <strong>{t.settle(app.partnerName)}</strong>
                    {state === "settled" ? <span className="t-small t-muted">{t.settled}</span> : null}
                  </span>
                </li>
              </ol>
            )}
            <p className="t-small t-muted fin-note">{t.note(app.partnerName)}</p>
            <p className="t-small">
              <Link href={`/orders/${app.orderNumber}`}>{t.viewOrder(app.orderNumber)}</Link>
            </p>
            {canPay && deposit !== undefined ? (
              <div className="fin-bar">
                <DepositButton applicationId={app.id} phone={c.phone} label={t.pay(KES_NUMBER.format(deposit))} sending={t.sending} sentText={t.sentText(maskPhone(c.phone))} />
              </div>
            ) : state === "approved" && app.depositWaiting ? (
              <p className="notice notice-info fin-bar" role="status">
                {t.sentText(maskPhone(c.phone))}
              </p>
            ) : null}
            {mock && (app.depositWaiting || state === "deposit_paid") ? (
              <div className="dev-panel" role="note">
                <strong>Test site: play the phone and the partner (mock ERP)</strong>
                {app.depositWaiting ? (
                  <form action={mockDepositAction.bind(null, app.status!.applicationId)}>
                    <button type="submit" className="chip chip-sm">
                      Enter PIN for the deposit
                    </button>
                  </form>
                ) : (
                  <form action={mockSettleAction.bind(null, app.status!.applicationId)}>
                    <button type="submit" className="chip chip-sm">
                      Partner pays Deed
                    </button>
                  </form>
                )}
              </div>
            ) : null}
            {apps.length > 1 ? (
              <nav aria-label={t.others} className="fin-others">
                <h3 className="t-h3">{t.others}</h3>
                <ul>
                  {apps
                    .filter((a) => a.id !== app.id)
                    .map((a) => (
                      <li key={a.id}>
                        <Link href={`/account/financing?order=${a.orderNumber}`}>
                          {a.item} · {a.partnerName} · {a.orderNumber}
                        </Link>
                      </li>
                    ))}
                </ul>
              </nav>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
