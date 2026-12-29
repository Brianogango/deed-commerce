"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import type { CustomerUpdate } from "@/lib/order-updates";
import { markUpdatesSeen } from "@/lib/updates-client";

/**
 * The customer's updates, newest first. Opening the page is "having seen them": the bell's
 * count clears, and the ones that were new on this visit keep a "New" tag until they leave.
 */
export function UpdatesList({ items, t, locale }: { items: CustomerUpdate[]; t: { isNew: string; view: string }; locale: string }) {
  const [seenBefore, setSeenBefore] = useState<number | null>(null);
  useEffect(() => {
    setSeenBefore(markUpdatesSeen());
  }, []);
  const when = (iso: string) => new Date(iso).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" });
  return (
    <ul className="row-list updates-list">
      {items.map((u) => (
        <li key={u.id}>
          <span className="row-main">
            <span>
              {seenBefore !== null && new Date(u.at).getTime() > seenBefore ? <span className="chip-tag">{t.isNew}</span> : null}
              {u.text}
            </span>
            <span className="t-small t-muted">{when(u.at)}</span>
          </span>
          <span className="row-actions">
            <Link href={u.href} className="text-link">
              {t.view} ›
            </Link>
          </span>
        </li>
      ))}
    </ul>
  );
}
