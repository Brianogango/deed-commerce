import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { Icon } from "@/components/Icon";
import { ProductImage } from "@/components/ProductImage";
import { WarrantyChip } from "@/components/WarrantyChip";
import { accountScope, ownedItems } from "@/lib/account";
import { getProduct } from "@/lib/erp/client";
import { exchangeableDevices } from "@/lib/exchanges";
import { formatLongDate } from "@/lib/format";
import { portalLink, whatsappLink } from "@/lib/site";

export const metadata: Metadata = { title: "My devices", robots: { index: false } };

/**
 * Devices (A3.4): every device the customer owns from Deed, and what they can
 * do with it. Actions pre-fill the repair and warranty pages.
 */
export default async function DevicesPage({ searchParams }: PageProps<"/[lang]/account/devices">) {
  const { session, orderWhere } = await accountScope("/account/devices");
  const owned = (await ownedItems(orderWhere)).filter((o) => o.item.sellingMode === "DEED_RENEWED" || o.item.warrantyMonths > 0);
  const raw = (await searchParams).id;
  const selected = owned.find((o) => o.item.id === raw) ?? owned[0];
  const exchangeable = selected ? Boolean((await exchangeableDevices(orderWhere)).find((d) => d.item.id === selected.item.id)?.eligibility.eligible) : false;
  const product = selected ? await getProduct(selected.item.erpProductId).catch(() => null) : null;

  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/devices" />
      <h2 className="t-h2" style={{ marginBottom: 16 }}>
        My devices
      </h2>
      {!owned.length ? (
        <div className="state">
          <div className="state-mark">
            <Icon name="laptop" />
          </div>
          <p>Devices you buy from Deed appear here with their serial and warranty.</p>
          <Link href="/c/laptops" className="btn btn-secondary">
            Shop laptops
          </Link>
        </div>
      ) : (
        <div className="devices">
          <ul className="card device-list">
            {owned.map((o) => (
              <li key={o.item.id}>
                <Link href={`/account/devices?id=${o.item.id}`} scroll={false} aria-current={o.item.id === selected?.item.id ? "true" : undefined}>
                  <strong>{o.item.name.split(" · ")[0]}</strong>
                  <span className="t-small t-muted">
                    {o.item.serialMasked ? `S/N ${o.item.serialMasked} · ` : ""}
                    {o.warranty.status === "active" ? `warranty ${o.warranty.daysLeft} days` : o.warranty.status === "pending" ? (o.order.state === "PREPARING" ? "Preparing" : "On its way") : o.warranty.cover}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {selected ? (
            <div className="card device-detail">
              <div className="device-top">
                <span className="device-well">{product ? <ProductImage product={product} sizes="120px" /> : <Icon name="laptop" />}</span>
                <div>
                  <h3 className="t-h3">{selected.item.name.split(" · ")[0]}</h3>
                  <p className="t-small t-muted">
                    Bought {formatLongDate(selected.order.paidAt!)} · online, order {selected.order.number}
                    {selected.item.name.includes("Grade") ? ` · ${selected.item.name.split(" · ")[1]}` : ""}
                  </p>
                </div>
              </div>
              <dl className="specs-table" style={{ gridTemplateColumns: "1fr" }}>
                {(product?.specs ?? []).slice(0, 3).map((s) => (
                  <div key={s.label}>
                    <dt>{s.label}</dt>
                    <dd>{s.value}</dd>
                  </div>
                ))}
                {selected.item.serialMasked ? (
                  <div>
                    <dt>Serial</dt>
                    <dd>{selected.item.serialMasked}</dd>
                  </div>
                ) : null}
                <div>
                  <dt>Warranty</dt>
                  <dd>
                    <WarrantyChip w={selected.warranty} />
                  </dd>
                </div>
              </dl>
              <div className="action-row">
                <a className="btn btn-secondary" href={portalLink(`/repair/new?serial=${encodeURIComponent(selected.item.erpUnitId ?? selected.item.erpProductId)}`) ?? whatsappLink(`Hello Deed, I'd like to book a repair for my ${selected.item.name} (order ${selected.order.number}${selected.item.serialMasked ? `, serial ending ${selected.item.serialMasked.replace(/•/g, "")}` : ""}).`)} rel="noopener">
                  Book a repair ↗
                </a>
                {selected.item.sellingMode === "DEED_RENEWED" ? (
                  <Link href="/c/parts-accessories?category=ram-and-ssds" className="text-link">
                    Upgrade memory ›
                  </Link>
                ) : null}
                {exchangeable ? (
                  <Link href={`/account/exchange?item=${selected.item.id}`} className="text-link">
                    Exchange it ›
                  </Link>
                ) : null}
                <Link href={`/account/returns/new?order=${selected.order.number}`} className="text-link">
                  Return it ›
                </Link>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
