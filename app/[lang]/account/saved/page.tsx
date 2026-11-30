import type { Metadata } from "next";
import Link from "next/link";

import { AccountHeader } from "@/components/AccountTabs";
import { Icon } from "@/components/Icon";
import { SavedRow } from "@/components/saved/SavedRow";
import { requireSession } from "@/lib/auth/session";
import { isMockMode } from "@/lib/erp/client";
import { savedItems } from "@/lib/saved";

export const metadata: Metadata = { title: "Saved items", robots: { index: false } };

/** Saved items and price alerts (A3.11). */
export default async function SavedPage() {
  const session = await requireSession("/account/saved");
  const items = await savedItems(session.customerId);
  const mock = isMockMode() && process.env.SITE_ENV !== "production";
  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/saved" />
      <div className="card" style={{ maxWidth: 720, padding: 24 }}>
        <h2 className="t-h3">Saved</h2>
        {items.length ? (
          <ul className="saved-list">
            {items.map((i) => (
              <SavedRow
                key={i.row.id}
                id={i.row.erpProductId}
                name={i.product ? (i.product.unit ? `${i.product.name.split(" — ")[0]} · Grade ${i.product.unit.passport.grade}` : i.product.name) : "Item no longer listed"}
                href={i.href}
                price={i.price}
                savedPrice={i.row.savedPrice}
                alertBelow={i.row.alertBelow}
                available={i.available}
                mock={mock}
                cart={<Icon name="cart-shopping" />}
                icon={<Icon name="laptop" />}
              />
            ))}
          </ul>
        ) : (
          <p className="t-body2" style={{ marginTop: 8 }}>
            Tap the heart on anything you like. You can ask us to text you when its price drops.
          </p>
        )}
        <p className="t-small t-muted" style={{ marginTop: 14 }}>
          Price alerts come by SMS. <Link href="/account/messages">Message preferences</Link>
        </p>
      </div>
    </div>
  );
}
