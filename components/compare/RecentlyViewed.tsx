"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { useText } from "@/components/LangProvider";

import { MAX_RECENT, readIds, RECENT_KEY, writeIds } from "./compare-store";

interface Summary {
  id: string;
  name: string;
  specs: string;
  href: string;
  price: number;
  deal?: number;
  available: boolean;
}

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

/** Remembers a product view in this browser (no tracking on the server). */
export function RecordView({ productId }: { productId: string }) {
  useEffect(() => {
    writeIds(RECENT_KEY, [productId, ...readIds(RECENT_KEY).filter((x) => x !== productId)].slice(0, MAX_RECENT));
  }, [productId]);
  return null;
}

/** "Recently viewed" (Phase 4), shown on the empty cart and the home page. Current prices from the catalogue. */
export function RecentlyViewed({ title, exclude, limit = 6 }: { title?: string; exclude?: string; limit?: number }) {
  const t = useText({ en: { title: "Recently viewed", gone: "No longer available" }, sw: { title: "Ulivyoangalia hivi karibuni", gone: "Haipatikani tena" } });
  const [items, setItems] = useState<Summary[] | null>(null);
  useEffect(() => {
    const ids = readIds(RECENT_KEY).filter((x) => x !== exclude).slice(0, limit);
    if (!ids.length) {
      setItems([]);
      return;
    }
    fetch(`/api/products/summary?ids=${ids.map(encodeURIComponent).join(",")}`)
      .then((r) => r.json())
      .then((j: { data: Summary[] }) => setItems(j.data))
      .catch(() => setItems([]));
  }, [exclude, limit]);
  if (!items?.length) return null;
  return (
    <section className="recent" aria-labelledby="recent-title">
      <p className="eyebrow" id="recent-title">
        {title ?? t.title}
      </p>
      <ul className="recent-list">
        {items.map((i) => (
          <li key={i.id}>
            <Link href={i.href}>
              <strong>{i.name}</strong>
              <span className="t-small t-muted">{i.available ? i.specs : t.gone}</span>
            </Link>
            <span className="price">
              KES {KES.format(i.price)}
              {i.deal ? <span className="badge badge-deal">−{i.deal}%</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
