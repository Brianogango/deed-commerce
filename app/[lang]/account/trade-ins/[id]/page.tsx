import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AccountHeader } from "@/components/AccountTabs";
import { Icon } from "@/components/Icon";
import { MockTradeIn, OfferChoice } from "@/components/tradein/TradeInControls";
import { requireSession, sinceSignIn } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { isMockMode } from "@/lib/erp/client";
import { tradeInStatus } from "@/lib/erp/tradeins";
import { formatKes } from "@/lib/format";
import { translateMessage } from "@/lib/i18n/messages";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Trade-in",
    steps: ["Booked", "Inspected", "Accepted", "Settled"],
    heading: (n: string) => `Trade-in ${n}`,
    indicative: "Indicative · confirmed at inspection",
    asCredit: "As store credit",
    byMpesa: "By M-Pesa",
    bring: "Bring it to the Deed shop or any Deed Xpress point with its charger, or hand it over when you collect an order. Remove any passwords; we wipe it either way.",
    inspected: "Our technician has inspected your device.",
    offerAfter: "Offer after inspection",
    orCredit: (a: string) => `or ${a} as store credit`,
    accepted: "Accepted.",
    creditAdded: "Your store credit is being added.",
    mpesaOnWay: "Your M-Pesa payment is on its way.",
    done: "Done.",
    declined: "You declined the offer. Collect your device from where you left it.",
    mockInspect: "Technician inspects the device",
    mockSettle: "Complete the settlement",
  },
  sw: {
    title: "Kubadilisha kifaa",
    steps: ["Imewekwa", "Imekaguliwa", "Imekubaliwa", "Imelipwa"],
    heading: (n: string) => `Kubadilisha ${n}`,
    indicative: "Makadirio · yanathibitishwa wakati wa ukaguzi",
    asCredit: "Kama salio la duka",
    byMpesa: "Kwa M-Pesa",
    bring: "Ilete kwenye duka la Deed au kituo chochote cha Deed Xpress pamoja na chaja yake, au uikabidhi unapochukua oda. Ondoa nywila zote; tunaifuta kwa vyovyote vile.",
    inspected: "Fundi wetu amekagua kifaa chako.",
    offerAfter: "Bei baada ya ukaguzi",
    orCredit: (a: string) => `au ${a} kama salio la duka`,
    accepted: "Imekubaliwa.",
    creditAdded: "Salio lako la duka linaongezwa.",
    mpesaOnWay: "Malipo yako ya M-Pesa yako njiani.",
    done: "Imekamilika.",
    declined: "Umekataa bei. Chukua kifaa chako ulipokiacha.",
    mockInspect: "Technician inspects the device",
    mockSettle: "Complete the settlement",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/trade-ins/[id]">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/** The account shows the inspected offer from the ERP for the customer to accept (A1.15). */
export default async function TradeInStatusPage({ params }: PageProps<"/[lang]/account/trade-ins/[id]">) {
  const { id } = await params;
  const { lang } = await pageLang(params);
  const tx = T[lang];
  const STEPS = tx.steps;
  const session = await requireSession(`/account/trade-ins/${id}`);
  const t = await db.tradeInRequest.findFirst({ where: { id, customerId: session.customerId, ...sinceSignIn(session) } });
  if (!t) notFound();
  const st = t.erpBuyBackId ? await tradeInStatus(t.erpBuyBackId).catch(() => null) : null;
  const state = st?.state ?? "booked";
  const at = { booked: 0, inspected: 1, accepted: 2, settled: 3, declined: 1 }[state];
  const mock = isMockMode() && process.env.SITE_ENV !== "production";

  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/trade-ins" />
      <div className="card" style={{ maxWidth: 600, padding: 24 }}>
        <h2 className="t-h2">{tx.heading(t.number ?? "")}</h2>
        <p className="t-small t-muted">
          {t.brand} {t.model}
          {t.processor ? ` · ${t.processor}` : ""}
          {t.memory ? ` · ${t.memory}` : ""}
        </p>
        <ol className="mini-steps">
          {STEPS.map((s, i) => (
            <li key={s} className={i < at || (state === "settled" && i === 3) ? "is-done" : i === at ? "is-now" : ""}>
              <span>{i < at || (state === "settled" && i === 3) ? <Icon name="check" /> : i + 1}</span>
              {s}
            </li>
          ))}
        </ol>
        {state === "booked" ? (
          <>
            <div className="offer-card">
              <span className="t-small">{tx.indicative}</span>
              <strong>{formatKes(t.indicativePrice ?? 0)}</strong>
              <span className="t-small">{t.settlement === "store_credit" ? tx.asCredit : tx.byMpesa}</span>
            </div>
            <p className="notice notice-info" style={{ marginTop: 14 }}>
              <Icon name="store" />
              <span>{tx.bring}</span>
            </p>
          </>
        ) : state === "inspected" && st?.offerPrice ? (
          <>
            <p className="t-body2">{translateMessage(st.note ?? undefined, lang) ?? tx.inspected}</p>
            <div className="offer-card">
              <span className="t-small">{tx.offerAfter}</span>
              <strong>{formatKes(st.offerPrice)}</strong>
              <span className="t-small">{tx.orCredit(formatKes(st.storeCreditOffer ?? st.offerPrice))}</span>
            </div>
            <OfferChoice id={t.id} offer={st.offerPrice} credit={st.storeCreditOffer ?? st.offerPrice} />
          </>
        ) : state === "accepted" ? (
          <p className="notice notice-info">
            {tx.accepted} {t.settlement === "store_credit" ? tx.creditAdded : tx.mpesaOnWay}
          </p>
        ) : state === "settled" ? (
          <p className="notice notice-success">
            <Icon name="check" />
            <span>{translateMessage(st?.note ?? undefined, lang) ?? tx.done}</span>
          </p>
        ) : (
          <p className="notice notice-warning">{tx.declined}</p>
        )}
        {mock && (state === "booked" || state === "accepted") ? <MockTradeIn id={t.id} label={state === "booked" ? tx.mockInspect : tx.mockSettle} /> : null}
      </div>
    </div>
  );
}
