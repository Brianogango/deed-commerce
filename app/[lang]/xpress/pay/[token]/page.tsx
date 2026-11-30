import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ContinueFromLink } from "@/components/agent/ContinueFromLink";
import { Icon } from "@/components/Icon";
import { findLink } from "@/lib/agent-app";
import { getSession } from "@/lib/auth/session";
import { getLocations } from "@/lib/erp/client";
import { formatKes } from "@/lib/format";

export const metadata: Metadata = { title: "Pay Deed", robots: { index: false } };

/**
 * A Deed Xpress agent's payment link (A5.3), as the customer sees it. The
 * customer pays Deed directly at checkout and collects at the agent's point.
 */
export default async function AgentLinkPage({ params }: PageProps<"/[lang]/xpress/pay/[token]">) {
  const { token } = await params;
  const link = await findLink(token);
  if (!link) notFound();
  const [point, session] = await Promise.all([getLocations().then((l) => l.find((x) => x.id === link.pointId)).catch(() => undefined), getSession()]);
  const lines = link.lines as unknown as { productId: string; name: string; quantity: number; unitPrice: number }[];
  const expired = link.expiresAt.getTime() < Date.now();
  return (
    <div className="container" style={{ maxWidth: 560 }}>
      <div className="card stack-3" style={{ padding: 24, margin: "28px 0" }}>
        <p className="eyebrow">Deed Xpress · {point?.name ?? "collection point"}</p>
        <h1 className="t-h2">Your items from Deed</h1>
        <ul className="order-items">
          {lines.map((l) => (
            <li key={l.productId} className="card">
              <span>
                <strong>{l.name}</strong>
                {l.quantity > 1 ? <span className="t-small t-muted">Qty {l.quantity}</span> : null}
              </span>
              <span className="price">{formatKes(l.unitPrice * l.quantity)}</span>
            </li>
          ))}
        </ul>
        <dl className="summary-rows">
          <div>
            <dt>Collect at {point?.name ?? "the agent's point"}</dt>
            <dd>Free</dd>
          </div>
          <div className="summary-total">
            <dt>Total</dt>
            <dd className="price">{formatKes(link.total)}</dd>
          </div>
        </dl>
        <p className="notice notice-info">
          <Icon name="shield-halved" />
          <span>You pay Deed directly by M-Pesa or card at checkout, never the agent. The price is confirmed when your items are held.</span>
        </p>
        {link.orderNumber ? (
          <p className="t-body2">This link was used for order {link.orderNumber}.</p>
        ) : expired ? (
          <p className="t-body2">This link has expired. Ask the agent to send a new one.</p>
        ) : (
          <ContinueFromLink token={token} signedIn={Boolean(session)} />
        )}
      </div>
    </div>
  );
}
