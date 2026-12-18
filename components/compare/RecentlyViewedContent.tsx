"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { useText } from "@/components/LangProvider";

import { readIds, RECENT_KEY } from "./compare-store";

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

/** "Recently viewed" (Phase 4), shown on the empty cart and the home page. Current prices from the catalogue. */
/** availableOnly (the home page): products still for sale only, so the list is never a row of "No longer available". */
export function RecentlyViewed({ title, exclude, limit = 6, availableOnly = false }: { title?: string; exclude?: string; limit?: number; availableOnly?: boolean }) {
  const t = useText({ en: { title: "Recently viewed", gone: "No longer available" }, sw: { title: "Ulivyoangalia hivi karibuni", gone: "Haipatikani tena" } });
  const [items, setItems] = useState<Summary[] | null>(null);
  useEffect(() => {
    // Ask for more than shown: units of one model come back once, so the list can shrink.
    const ids = readIds(RECENT_KEY).filter((x) => x !== exclude).slice(0, 12);
    if (!ids.length) {
      setItems([]);
      return;
    }
    fetch(`/api/products/summary?ids=${ids.map(encodeURIComponent).join(",")}${exclude ? `&exclude=${encodeURIComponent(exclude)}` : ""}`)
      .then((r) => r.json())
      .then((j: { data: Summary[] }) => setItems(j.data.filter((i) => !availableOnly || i.available).slice(0, limit)))
      .catch(() => setItems([]));
  }, [exclude, limit, availableOnly]);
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
