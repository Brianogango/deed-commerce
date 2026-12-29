import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { EmptyState } from "@/components/EmptyState";
import { accountScope } from "@/lib/account";
import { db } from "@/lib/db";
import { formatLongDate, KES_NUMBER } from "@/lib/format";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { maskReceipt } from "@/lib/orders";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Billing",
    payLater: (n: number) => (n === 1 ? "You have a pay-later application." : `You have ${n} pay-later applications.`),
    payLaterLink: "See its status",
    payment: (n: string) => `Payment · order ${n}`,
    card: "Card",
    invoice: (n: string) => `Tax invoice ${n}`,
    invoiceIssuing: "Tax invoice · issuing…",
    refund: (n: string) => `Refund · return ${n}`,
    toMpesa: (p: string) => `To M-Pesa ${p}•••`,
    toCard: (c: string) => (c ? `To your card · ${c}` : "To your card"),
    receipt: "Receipt (PDF)",
    creditNote: (n: string) => `Credit note ${n}`,
    creditIssuing: "Credit note · issuing…",
    cols: { date: "Date", what: "What", paidWith: "Paid with", kes: "KES", doc: "Document" },
    empty: "Payments, tax invoices and refunds appear here.",
    note: "Tax invoices are issued through KRA eTIMS; the KRA copy is sent to you once KRA has accepted it. Business invoices carry your company KRA PIN.",
  },
  sw: {
    title: "Malipo",
    payLater: (n: number) => (n === 1 ? "Una ombi la kulipa baadaye." : `Una maombi ${n} ya kulipa baadaye.`),
    payLaterLink: "Angalia hali yake",
    payment: (n: string) => `Malipo · oda ${n}`,
    card: "Kadi",
    invoice: (n: string) => `Ankara ya kodi ${n}`,
    invoiceIssuing: "Ankara ya kodi · inatolewa…",
    refund: (n: string) => `Kurejeshewa pesa · urudishaji ${n}`,
    toMpesa: (p: string) => `Kwa M-Pesa ${p}•••`,
    toCard: (c: string) => (c ? `Kwa kadi yako · ${c}` : "Kwa kadi yako"),
    receipt: "Risiti (PDF)",
    creditNote: (n: string) => `Hati ya salio ${n}`,
    creditIssuing: "Hati ya salio · inatolewa…",
    cols: { date: "Tarehe", what: "Nini", paidWith: "Ulilipa kwa", kes: "KES", doc: "Hati" },
    empty: "Malipo, ankara za kodi na marejesho ya pesa yanaonekana hapa.",
    note: "Ankara za kodi zinatolewa kupitia KRA eTIMS; nakala ya KRA inatumwa kwako KRA ikishaikubali. Ankara za biashara zina KRA PIN ya kampuni yako.",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/billing">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/**
 * Billing (A3.6): every payment, receipt, tax invoice and credit note.
 * An invoice shows "Issuing…" until the ERP has numbered it. The store is not told
 * whether KRA has accepted it, so it never claims that (it used to print "eTIMS ✓").
 * Refunds go back the way the order was paid: to the card, or to the M-Pesa number.
 */
export default async function BillingPage({ params }: PageProps<"/[lang]/account/billing">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const { session, orderWhere } = await accountScope("/account/billing");
  const [payments, refunds, financing] = await Promise.all([
    db.payment.findMany({ where: { status: "BOOKED", order: orderWhere }, include: { order: true }, orderBy: { createdAt: "desc" } }),
    db.returnRequest.findMany({ where: { order: orderWhere, refundStatus: { in: ["SENT", "COMPLETED"] } }, include: { order: { include: { payments: { where: { status: "BOOKED" }, orderBy: { updatedAt: "desc" }, take: 1 } } } }, orderBy: { updatedAt: "desc" } }),
    db.financingApplication.count({ where: { order: orderWhere } }),
  ]);
  const rows = [
    ...payments.map((p) => ({
      key: p.id,
      at: p.createdAt,
      what: t.payment(p.order.number),
      href: `/orders/${p.order.number}`,
      method: p.method === "CARD" ? `${t.card}${p.cardSummary ? ` · ${p.cardSummary}` : ""}` : p.mpesaReceipt ? `M-Pesa · ${maskReceipt(p.mpesaReceipt)}` : "M-Pesa",
      amount: p.amount,
      doc: p.order.invoiceNumber ? t.invoice(p.order.invoiceNumber) : t.invoiceIssuing,
      receipt: `/api/orders/${encodeURIComponent(p.order.number)}/receipt` as string | null,
    })),
    ...refunds.map((r) => ({
      key: r.id,
      at: r.updatedAt,
      what: t.refund(r.number ?? ""),
      href: `/account/returns/${r.id}`,
      method: r.order.payments[0]?.method === "CARD" ? t.toCard(r.order.payments[0].cardSummary ?? "") : r.refundPhone ? t.toMpesa(r.refundPhone.slice(0, 6)) : "M-Pesa",
      amount: -(r.refundAmount ?? 0),
      doc: r.creditNote ? t.creditNote(r.creditNote) : t.creditIssuing,
      receipt: null as string | null,
    })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());

  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/billing" />
      <h2 className="t-h2" style={{ marginBottom: 16 }}>
        {t.title}
      </h2>
      {financing ? (
        <p className="notice notice-info" style={{ marginBottom: 16 }}>
          <span>
            {t.payLater(financing)} <Link href="/account/financing">{t.payLaterLink}</Link>
          </span>
        </p>
      ) : null}
      {rows.length ? (
        <div className="table-wrap" tabIndex={0}>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">{t.cols.date}</th>
                <th scope="col">{t.cols.what}</th>
                <th scope="col">{t.cols.paidWith}</th>
                <th scope="col">{t.cols.kes}</th>
                <th scope="col">{t.cols.doc}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <td>{formatLongDate(r.at, lang)}</td>
                  <td>
                    <Link href={r.href}>{r.what}</Link>
                  </td>
                  <td>{r.method}</td>
                  <td>
                    <strong className={r.amount < 0 ? "t-success" : undefined}>{r.amount < 0 ? `− ${KES_NUMBER.format(-r.amount)}` : KES_NUMBER.format(r.amount)}</strong>
                  </td>
                  <td>
                    {r.doc}
                    {r.receipt ? (
                      <>
                        {" · "}
                        <a href={r.receipt}>{t.receipt}</a>
                      </>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState icon="credit-card">{t.empty}</EmptyState>
      )}
      <p className="t-small t-muted" style={{ marginTop: 12 }}>
        {t.note}
      </p>
    </div>
  );
}
