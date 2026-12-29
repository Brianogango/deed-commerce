import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { Icon } from "@/components/Icon";
import { ReturnForm } from "@/components/ReturnForm";
import { accountScope } from "@/lib/account";
import { maskPhone } from "@/lib/auth/tokens";
import { formatDate } from "@/lib/format";
import { exchangeableDevices } from "@/lib/exchanges";
import { translateMessage } from "@/lib/i18n/messages";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { loadReturnable } from "@/lib/returns";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Return an item",
    choose: "Choose an order from",
    yourOrders: "your orders",
    toStart: "to start a return.",
    notYet: (n: string) => `Order ${n} hasn't reached you yet. You can ask for a return once you have it; to cancel before then, contact us.`,
    received: (n: string, d: string) => `Order ${n} · received ${d}`,
    eligible: (d: string) => `Eligible until ${d}`,
    past: "Past the return window? Faults are covered by the warranty:",
    claim: "make a claim",
  },
  sw: {
    title: "Rudisha bidhaa",
    choose: "Chagua oda kutoka",
    yourOrders: "oda zako",
    toStart: "ili kuanza kurudisha.",
    notYet: (n: string) => `Oda ${n} bado haijakufikia. Utaweza kuomba kurudisha ukishaipokea; kusitisha kabla ya hapo, wasiliana nasi.`,
    received: (n: string, d: string) => `Oda ${n} · ilipokelewa ${d}`,
    eligible: (d: string) => `Inaweza kurudishwa hadi ${d}`,
    past: "Muda wa kurudisha umepita? Hitilafu zinashughulikiwa na dhamana:",
    claim: "weka dai",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/returns/new">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

export default async function NewReturnPage({ params, searchParams }: PageProps<"/[lang]/account/returns/new">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const raw = (await searchParams).order;
  const number = typeof raw === "string" ? raw : "";
  const { session, orderWhere } = await accountScope(`/account/returns/new?order=${number}`);
  const data = number ? await loadReturnable(orderWhere, number) : null;
  // A device from this order that can still be exchanged (A3.12).
  const exchangeItem = data ? (await exchangeableDevices(orderWhere)).find((d) => d.order.number === number && d.eligibility.eligible)?.item.id : undefined;

  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/returns" />
      <div className="card" style={{ maxWidth: 640, padding: 24 }}>
        <h2 className="t-h2" style={{ marginBottom: 6 }}>
          {t.title}
        </h2>
        {!data ? (
          <p className="t-body2">
            {t.choose} <Link href="/account/orders">{t.yourOrders}</Link> {t.toStart}
          </p>
        ) : !data.handedOverAt ? (
          <p className="t-body2">
            {t.notYet(data.order.number)}
          </p>
        ) : (
          <>
            <p className="t-small t-muted" style={{ marginBottom: 18 }}>
              {t.received(data.order.number, formatDate(data.handedOverAt, lang))}
            </p>
            <ReturnForm
              order={data.order.number}
              refundTo={data.paidByCard ? (lang === "sw" ? data.cardLabel.replace(/^your card/, "kadi yako") : data.cardLabel) : `M-Pesa ${maskPhone(data.refundPhone)}`}
              exchangeHref={exchangeItem ? `/account/exchange?item=${exchangeItem}` : undefined}
              icon={<Icon name="box-open" />}
              lines={data.lines.map((l) => ({
                id: l.item.id,
                name: l.item.name,
                detail: l.eligibility.until ? t.eligible(formatDate(l.eligibility.until, lang)) : "",
                maxQty: l.maxQty,
                eligible: l.eligibility.eligible,
                why: translateMessage(l.eligibility.why, lang),
                reasons: l.eligibility.reasons,
                newItem: l.item.sellingMode === "NEW_STOCKED",
                unitPrice: l.item.unitPrice,
              }))}
            />
            {data.lines.some((l) => l.eligibility.warrantyRoute) ? (
              <p className="t-small t-muted" style={{ marginTop: 14 }}>
                {t.past} <Link href="/account/warranty">{t.claim}</Link>.
              </p>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
