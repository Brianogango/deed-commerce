import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { ExchangeBuilder } from "@/components/exchange/ExchangeBuilder";
import { Icon } from "@/components/Icon";
import { accountScope } from "@/lib/account";
import { db } from "@/lib/db";
import { exchangeableDevices, exchangeOptions } from "@/lib/exchanges";

export const metadata: Metadata = { title: "Exchange a device", robots: { index: false } };

const STATE = { requested: ["Requested", "tone-info"], approved: ["Approved", "tone-info"], completed: ["Completed", "tone-success"], declined: ["Declined", "tone-error"], cancelled: ["Cancelled", "tone-muted"] } as Record<string, [string, string]>;
const date = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Nairobi" });

/** Exchange a device (A3.12): pick the device, pick what you'd like instead, see the difference. */
export default async function ExchangePage({ searchParams }: PageProps<"/[lang]/account/exchange">) {
  const { session, orderWhere } = await accountScope("/account/exchange");
  const itemId = (await searchParams).item;
  const [devices, mine] = await Promise.all([exchangeableDevices(orderWhere), db.exchangeRequest.findMany({ where: { customerId: session.customerId, order: orderWhere }, orderBy: { createdAt: "desc" } })]);
  const picked = typeof itemId === "string" ? devices.find((d) => d.item.id === itemId && d.eligibility.eligible) : undefined;

  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/devices" />
      {picked && picked.eligibility.eligible ? (
        <div className="card" style={{ maxWidth: 640, padding: 24 }}>
          <h2 className="t-h2" style={{ marginBottom: 6 }}>
            Exchange
          </h2>
          <p className="t-small t-muted" style={{ marginBottom: 18 }}>
            Swap a device bought from Deed for another, with the price difference settled in one place.
          </p>
          <ExchangeBuilder
            itemId={picked.item.id}
            oldName={picked.item.name}
            oldSpecs={[picked.item.keySpecs, picked.item.serialMasked ? `S/N ${picked.item.serialMasked}` : null].filter(Boolean).join(" · ")}
            paid={picked.item.unitPrice}
            until={date(picked.eligibility.until)}
            options={await exchangeOptions(picked.product, picked.item.erpProductId)}
            icon={<Icon name="laptop" />}
          />
        </div>
      ) : (
        <div className="account-lists">
          <section className="card account-list">
            <h2 className="t-h3" style={{ marginBottom: 8 }}>
              Choose a device to exchange
            </h2>
            {devices.length ? (
              <ul>
                {devices.map((d) => (
                  <li key={d.item.id}>
                    <span>
                      <strong>{d.item.name}</strong>
                      <span className="t-small t-muted">{d.eligibility.eligible ? `Order ${d.order.number} · until ${date(d.eligibility.until)}` : d.eligibility.why}</span>
                    </span>
                    {d.eligibility.eligible ? (
                      <Link href={`/account/exchange?item=${d.item.id}`} className="btn btn-outline btn-sm">
                        Exchange
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="t-body2">Devices you buy from Deed appear here. You can exchange one within 14 days of receiving it, unmarked.</p>
            )}
          </section>
          <section className="card account-list">
            <h2 className="t-h3" style={{ marginBottom: 8 }}>
              Your exchanges
            </h2>
            {mine.length ? (
              <ul>
                {mine.map((x) => (
                  <li key={x.id}>
                    <Link href={`/account/exchange/${x.id}`}>
                      <strong>
                        {x.number} · {x.newName.split(" · ")[0]}
                      </strong>
                      <span className="t-small t-muted">for your {x.oldName.split(" · ")[0]}</span>
                    </Link>
                    <span className={`status-chip ${STATE[x.state]?.[1] ?? "tone-muted"}`}>{STATE[x.state]?.[0] ?? x.state}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="t-body2">No exchanges yet.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
