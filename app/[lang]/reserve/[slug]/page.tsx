import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ProductImage } from "@/components/ProductImage";
import { ReserveForm } from "@/components/vendor/ReserveForm";
import { requireSession } from "@/lib/auth/session";
import { productHref } from "@/lib/catalog";
import { getLocations, getProductBySlug } from "@/lib/erp/client";
import { formatKes } from "@/lib/format";
import { DELIVERY_FEE } from "@/lib/orders";

export const metadata: Metadata = { title: "Reserve", robots: { index: false } };

export default async function ReservePage({ params, searchParams }: PageProps<"/[lang]/reserve/[slug]">) {
  const { slug } = await params;
  const session = await requireSession(`/reserve/${slug}`);
  const product = await getProductBySlug(slug);
  if (!product?.vendorOption) notFound();
  const v = product.vendorOption;
  const qtyRaw = Number((await searchParams).qty ?? 1);
  const quantity = Number.isFinite(qtyRaw) ? Math.max(1, Math.min(10, Math.floor(qtyRaw))) : 1;
  const locations = (await getLocations().catch(() => [])).map((l) => ({ id: l.id, name: l.name, kind: l.kind }));
  const c = session.customer;

  return (
    <div className="container" style={{ maxWidth: 640 }}>
      <Link href={productHref(product)} className="back-link">
        ‹ Back to {product.name.split(" — ")[0]}
      </Link>
      <h1 className="t-h1" style={{ margin: "6px 0 14px" }}>
        Reserve
      </h1>
      <span className="status-chip tone-warning">Confirm availability</span>
      <div className="card reserve-item">
        <span className="mini-well">
          <ProductImage product={product} sizes="56px" />
        </span>
        <span>
          <strong>{product.name}</strong>
          <span className="t-small t-muted">
            {formatKes(v.price)}
            {quantity > 1 ? ` × ${quantity}` : ""} · from our partner · ready in {v.leadTimeDaysMin}–{v.leadTimeDaysMax} working days after payment
          </span>
        </span>
      </div>
      {v.orderable ? (
        <ReserveForm
          productId={product.id}
          quantity={quantity}
          defaultName={[c.firstName, c.lastName].filter(Boolean).join(" ")}
          defaultPhone={`0${c.phone.replace(/^\+254/, "")}`}
          deliveryFee={DELIVERY_FEE}
          locations={locations}
        />
      ) : (
        <p className="notice notice-warning">This item is unavailable to order right now. We&apos;ll show it again when our partner&apos;s price is approved.</p>
      )}
    </div>
  );
}
