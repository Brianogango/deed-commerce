import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ContinueFromLink } from "@/components/agent/ContinueFromLink";
import { Icon } from "@/components/Icon";
import { findLink } from "@/lib/agent-app";
import { getSession } from "@/lib/auth/session";
import { getLocations } from "@/lib/erp/client";
import { formatKes } from "@/lib/format";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Pay Deed",
    point: "collection point",
    heading: "Your items from Deed",
    qty: (n: number) => `Qty ${n}`,
    collectAt: (p: string) => `Collect at ${p}`,
    agentsPoint: "the agent's point",
    free: "Free",
    total: "Total",
    direct: "You pay Deed directly by M-Pesa or card at checkout, never the agent. The price is confirmed when your items are held.",
    used: (n: string) => `This link was used for order ${n}.`,
    expired: "This link has expired. Ask the agent to send a new one.",
  },
  sw: {
    title: "Lipa Deed",
    point: "kituo cha kuchukua",
    heading: "Bidhaa zako kutoka Deed",
    qty: (n: number) => `Idadi ${n}`,
    collectAt: (p: string) => `Chukua ${p}`,
    agentsPoint: "kwenye kituo cha wakala",
    free: "Bure",
    total: "Jumla",
    direct: "Unalipa Deed moja kwa moja kwa M-Pesa au kadi wakati wa malipo, kamwe si wakala. Bei inathibitishwa bidhaa zako zikiwekwa.",
    used: (n: string) => `Kiungo hiki kilitumika kwa oda ${n}.`,
    expired: "Kiungo hiki kimeisha muda. Muombe wakala akutumie kipya.",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/xpress/pay/[token]">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/**
 * A Deed Xpress agent's payment link (A5.3), as the customer sees it. The
 * customer pays Deed directly at checkout and collects at the agent's point.
 */
export default async function AgentLinkPage({ params }: PageProps<"/[lang]/xpress/pay/[token]">) {
  const { token } = await params;
  const { lang } = await pageLang(params);
  const t = T[lang];
  const link = await findLink(token);
  if (!link) notFound();
  const [point, session] = await Promise.all([getLocations().then((l) => l.find((x) => x.id === link.pointId)).catch(() => undefined), getSession()]);
  const lines = link.lines as unknown as { productId: string; name: string; quantity: number; unitPrice: number }[];
  const expired = link.expiresAt.getTime() < Date.now();
  return (
    <div className="container" style={{ maxWidth: 560 }}>
      <div className="card stack-3" style={{ padding: 24, margin: "28px 0" }}>
        <p className="eyebrow">Deed Xpress · {point?.name ?? t.point}</p>
        <h1 className="t-h2">{t.heading}</h1>
        <ul className="order-items">
          {lines.map((l) => (
            <li key={l.productId} className="card">
              <span>
                <strong>{l.name}</strong>
                {l.quantity > 1 ? <span className="t-small t-muted">{t.qty(l.quantity)}</span> : null}
              </span>
              <span className="price">{formatKes(l.unitPrice * l.quantity)}</span>
            </li>
          ))}
        </ul>
        <dl className="summary-rows">
          <div>
            <dt>{t.collectAt(point?.name ?? t.agentsPoint)}</dt>
            <dd>{t.free}</dd>
          </div>
          <div className="summary-total">
            <dt>{t.total}</dt>
            <dd className="price">{formatKes(link.total)}</dd>
          </div>
        </dl>
        <p className="notice notice-info">
          <Icon name="shield-halved" />
          <span>{t.direct}</span>
        </p>
        {link.orderNumber ? (
          <p className="t-body2">{t.used(link.orderNumber)}</p>
        ) : expired ? (
          <p className="t-body2">{t.expired}</p>
        ) : (
          <ContinueFromLink token={token} signedIn={Boolean(session)} />
        )}
      </div>
    </div>
  );
}
