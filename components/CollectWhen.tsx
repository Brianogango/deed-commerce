"use client";

import { useContext, useEffect, useState } from "react";

import { useLang } from "@/components/LangProvider";
import { Ctx, type Shop } from "./CollectionHoursProvider";
import { type CollectionDay, collectLine, dayWord } from "@/lib/collection-labels";

/**
 * "Collect today / tomorrow / Monday" worked out in the browser, at the moment the customer looks:
 * product pages and cards are cached for up to an hour, so a day decided when the page was built
 * could say "today" on a closed day. The shops' opening hours, holidays and cut-off come from the
 * layout (ERP GET /locations, lib/hours.ts); before that runs, the neutral fallback ("In stock") shows.
 */

export type Held = Array<{ locationId: string; quantity: number }>;

/** The earliest collection day for stock held at these locations; undefined until mounted, null when the hours aren't known. */
export function useCollectionDay(stock: Held, extraDays = 0): CollectionDay | null | undefined {
  const { shops, holidays, cutoffMins } = useContext(Ctx);
  const [day, setDay] = useState<CollectionDay | null | undefined>(undefined);
  const key = JSON.stringify(stock) + extraDays;
  useEffect(() => {
    const now = new Date();
    const at = (s: Shop) => ((stock.find((x) => x.locationId === s.id)?.quantity ?? 0) > 0 ? 0 : 1);
    let disposed = false;
    void import("@/lib/hours").then(({ earliest, nextCollection }) => {
      if (!disposed) setDay(earliest(shops.map((s) => nextCollection(s.hours, { now, holidays, cutoffMins, prepDays: Math.max(extraDays, at(s)) }))));
    }).catch(() => {}); // Keep the server's neutral stock label.
    return () => { disposed = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, shops, holidays, cutoffMins]);
  return day;
}

/** "Collect Monday from 09:00" in `template` ("{when}"), or `fallback` until known. `short` leaves out the time. */
export function CollectWhen({ stock, extraDays = 0, template = "{when}", fallback, short = false }: { stock: Held; extraDays?: number; template?: string; fallback: string; short?: boolean }) {
  const lang = useLang();
  const day = useCollectionDay(stock, extraDays);
  if (!day) return <>{fallback}</>;
  const when = short ? `${lang === "sw" ? "Chukua" : "Collect"} ${dayWord(day, lang)}` : collectLine(day, lang);
  return <>{template.replace("{when}", when)}</>;
}
