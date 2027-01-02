import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AccountHeader } from "@/components/AccountTabs";
import { Icon } from "@/components/Icon";
import { MockReturnAdvance } from "@/components/MockReturnAdvance";
import { accountScope } from "@/lib/account";
import { maskPhone } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { isMockMode } from "@/lib/erp/client";
import { formatKes } from "@/lib/format";
import { paidBy } from "@/lib/orders";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { REASONS, REASONS_SW, type ReturnReason } from "@/lib/return-rules";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Return",
    steps: { requested: "Requested", approved: "Approved", received: "Received", refunded: "Refunded", replaced: "Replaced" },
    declined: "We couldn't accept this return. We've sent the reason by SMS; contact us if you'd like to talk it through.",
    finance: "Received. Refunds over KES {financeOver} are approved by our Finance team; we'll SMS you, usually within one business day.",
    requested: "Received. Our after-sales team will check it and SMS you.",
    approved: "Approved. Bring it to your collection point with its box and accessories, or we'll arrange to collect it.",
    receivedRefund: "We have it and it checks out. Your refund is on its way.",
    receivedReplace: "We have it and your replacement is being prepared.",
    refundedCard: "Refunded to your card. Your bank may take a few days to show it.",
    refundedMpesa: "Refunded to your M-Pesa.",
    replaced: "Your replacement is ready.",
    heading: (n: string) => `Return ${n}`,
    progress: "Progress",
    items: "Items",
    reason: "Reason",
    refundTo: "Refund to",
    yourCard: (summary: string) => (summary ? `Your card (${summary})` : "Your card"),
    amount: "Amount",
    creditNote: "Credit note",
    whenReceived: "issued when received",
    outcome: "Outcome",
    replacement: "Replacement from stock",
    order: "Order",
  },
  sw: {
    title: "Kurudisha",
    steps: { requested: "Imeombwa", approved: "Imeidhinishwa", received: "Imepokelewa", refunded: "Pesa zimerejeshwa", replaced: "Imebadilishwa" },
    declined: "Hatukuweza kukubali urudishaji huu. Tumekutumia sababu kwa SMS; wasiliana nasi ukitaka kulijadili.",
    finance: "Imepokelewa. Marejesho ya zaidi ya KES {financeOver} yanaidhinishwa na timu yetu ya Fedha; tutakutumia SMS, kwa kawaida ndani ya siku moja ya kazi.",
    requested: "Imepokelewa. Timu yetu ya huduma baada ya mauzo itaikagua na kukutumia SMS.",
    approved: "Imeidhinishwa. Ilete kwenye kituo chako cha kuchukua pamoja na boksi na vifaa vyake, au tutapanga kuichukua.",
    receivedRefund: "Tumeipokea na iko sawa. Pesa zako ziko njiani.",
    receivedReplace: "Tumeipokea na kifaa chako mbadala kinaandaliwa.",
    refundedCard: "Pesa zimerejeshwa kwenye kadi yako. Benki yako inaweza kuchukua siku chache kuonyesha.",
    refundedMpesa: "Pesa zimerejeshwa kwenye M-Pesa yako.",
    replaced: "Kifaa chako mbadala kiko tayari.",
    heading: (n: string) => `Urudishaji ${n}`,
    progress: "Hatua",
    items: "Bidhaa",
    reason: "Sababu",
    refundTo: "Rejesha kwa",
    yourCard: (summary: string) => (summary ? `Kadi yako (${summary})` : "Kadi yako"),
    amount: "Kiasi",
    creditNote: "Hati ya salio",
    whenReceived: "inatolewa ikipokelewa",
    outcome: "Matokeo",
    replacement: "Kifaa mbadala kutoka stoo",
    order: "Oda",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/returns/[id]">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/** Return status (A3.3). States mirror the ERP return order (RMA). */
export default async function ReturnPage({ params }: PageProps<"/[lang]/account/returns/[id]">) {
  const { id } = await params;
  const { lang } = await pageLang(params);
  const t = T[lang];
  const { session, orderWhere } = await accountScope(`/account/returns/${id}`);
  const r = await db.returnRequest.findFirst({ where: { id, order: orderWhere }, include: { order: true, lines: { include: { orderItem: true } } } });
  if (!r) notFound();
  const refund = r.preferredResolution === "refund";
  const paid = await paidBy(r.orderId);
  const steps = [t.steps.requested, t.steps.approved, t.steps.received, refund ? t.steps.refunded : t.steps.replaced];
  const at = { REQUESTED: 0, APPROVED: 1, RECEIVED: 2, REFUNDED: 3, REPLACED: 3, PARTLY_REFUNDED: 3, DECLINED: -1, CLOSED: 3 }[r.state];
  const message =
    r.state === "DECLINED"
      ? t.declined
      : r.state === "REQUESTED"
        ? r.needsFinanceApproval && r.refundStatus === "AWAITING_APPROVAL"
          ? t.finance
          : t.requested
        : r.state === "APPROVED"
          ? t.approved
          : r.state === "RECEIVED"
            ? refund
              ? t.receivedRefund
              : t.receivedReplace
            : refund
              ? paid.method === "card"
                ? t.refundedCard
                : t.refundedMpesa
              : t.replaced;

  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/returns" />
      <div className="card" style={{ maxWidth: 640, padding: 24 }}>
        <h2 className="t-h2">{t.heading(r.number ?? "")}</h2>
        <ol className="mini-steps" aria-label={t.progress}>
          {steps.map((s, i) => (
            <li key={s} className={i < at || (i === at && i === steps.length - 1) ? "is-done" : i === at ? "is-now" : ""}>
              <span>{i < at || (i === at && i === steps.length - 1) ? <Icon name="check" /> : i + 1}</span>
              {s}
            </li>
          ))}
        </ol>
        <p className={`notice ${r.state === "DECLINED" ? "notice-error" : "notice-info"}`}>
          <Icon name={r.state === "APPROVED" ? "truck-fast" : "rotate-left"} />
          <span>{message}</span>
        </p>
        <dl className="outcome-rows card" style={{ marginTop: 16 }}>
          <div>
            <dt>{t.items}</dt>
            <dd>{r.lines.map((l) => `${l.orderItem.name}${l.quantity > 1 ? ` × ${l.quantity}` : ""}`).join(", ")}</dd>
          </div>
          <div>
            <dt>{t.reason}</dt>
            <dd>{(lang === "sw" ? REASONS_SW : REASONS)[r.reason as ReturnReason]?.label ?? r.reason}</dd>
          </div>
          {refund ? (
            <>
              <div>
                <dt>{t.refundTo}</dt>
                <dd>{paid.method === "card" ? t.yourCard(paid.label.match(/\((.*)\)/)?.[1] ?? "") : `M-Pesa ${r.refundPhone ? maskPhone(r.refundPhone) : ""}`}</dd>
              </div>
              <div>
                <dt>{t.amount}</dt>
                <dd>{formatKes(r.refundAmount ?? 0)}</dd>
              </div>
              <div>
                <dt>{t.creditNote}</dt>
                <dd>{r.creditNote ?? t.whenReceived}</dd>
              </div>
            </>
          ) : (
            <div>
              <dt>{t.outcome}</dt>
              <dd>{t.replacement}</dd>
            </div>
          )}
          <div>
            <dt>{t.order}</dt>
            <dd>{r.order.number}</dd>
          </div>
        </dl>
        {isMockMode() && process.env.SITE_ENV !== "production" && !["REFUNDED", "REPLACED", "DECLINED"].includes(r.state) ? <MockReturnAdvance id={r.id} /> : null}
      </div>
    </div>
  );
}
