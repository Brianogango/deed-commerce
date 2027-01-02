import { expressMinutes, expressLabel } from "@/lib/express";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ProductImage } from "@/components/ProductImage";
import { ReserveForm } from "@/components/vendor/ReserveForm";
import { requirePhoneSession } from "@/lib/auth/session";
import { productHref } from "@/lib/catalog";
import { getLocations, getProductBySlug } from "@/lib/erp/client";
import { formatKes, fullName } from "@/lib/format";
import { DELIVERY_FEE } from "@/lib/orders";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Reserve",
    back: (name: string) => `‹ Back to ${name}`,
    confirm: "Confirm availability",
    partner: (min: number, max: number) => ` · from our partner · ready in ${min}–${max} working days after payment`,
    unavailable: "This item is unavailable to order right now. We'll show it again when our partner's price is approved.",
  },
  sw: {
    title: "Weka",
    back: (name: string) => `‹ Rudi kwa ${name}`,
    confirm: "Inathibitishwa kama ipo",
    partner: (min: number, max: number) => ` · kutoka kwa mshirika wetu · tayari baada ya siku ${min}–${max} za kazi tangu ulipe`,
    unavailable: "Bidhaa hii haiwezi kuagizwa kwa sasa. Tutaionyesha tena bei ya mshirika wetu ikiidhinishwa.",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/reserve/[slug]">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

export default async function ReservePage({ params, searchParams }: PageProps<"/[lang]/reserve/[slug]">) {
  const { slug } = await params;
  const { lang } = await pageLang(params);
  const t = T[lang];
  const session = await requirePhoneSession(`/reserve/${slug}`);
  const product = await getProductBySlug(slug);
  if (!product?.vendorOption) notFound();
  const v = product.vendorOption;
  const minutes = v.orderable && v.maxQty !== 0 ? expressMinutes(v) : null;
  const qtyRaw = Number((await searchParams).qty ?? 1);
  const quantity = Number.isFinite(qtyRaw) ? Math.max(1, Math.min(10, Math.floor(qtyRaw))) : 1;
  const locations = (await getLocations().catch(() => [])).map((l) => ({ id: l.id, name: l.name, kind: l.kind }));
  const c = session.customer;

  return (
    <div className="container" style={{ maxWidth: 640 }}>
      <Link href={productHref(product)} className="back-link">
        {t.back(product.name.split(" — ")[0] ?? "")}
      </Link>
      <h1 className="t-h1" style={{ margin: "6px 0 14px" }}>
        {t.title}
      </h1>
      <span className="status-chip tone-warning">{t.confirm}</span>
      <div className="card reserve-item">
        <span className="mini-well">
          <ProductImage product={product} sizes="56px" />
        </span>
        <span>
          <strong>{product.name}</strong>
          <span className="t-small t-muted">
            {formatKes(v.price)}
            {quantity > 1 ? ` × ${quantity}` : ""}
            {minutes ? " · " + expressLabel(lang, minutes).label : v.orderable && v.maxQty !== 0 ? t.partner(v.leadTimeDaysMin, v.leadTimeDaysMax) : null}
          </span>
        </span>
      </div>
      {v.orderable && v.maxQty !== 0 ? (
        <ReserveForm
          productId={product.id}
          quantity={quantity}
          defaultName={fullName(c)}
          defaultPhone={`0${c.phone.replace(/^\+254/, "")}`}
          deliveryFee={DELIVERY_FEE}
          locations={locations}
        />
      ) : (
        <p className="notice notice-warning">{t.unavailable}</p>
      )}
    </div>
  );
}
