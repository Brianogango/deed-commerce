"use client";

import { useContext, useEffect, useState } from "react";
import { Ctx } from "./CollectionHoursProvider";
import { useLang } from "./LangProvider";
import { expressLabel } from "@/lib/express";

export function ExpressAvailability({ minutes }: { minutes: number }) {
  const lang = useLang();
  const { shops, holidays, cutoffMins } = useContext(Ctx);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | undefined;
    void import("@/lib/hours").then(({ nextCollection }) => {
      if (cancelled) return;
      const refresh = () => setOpen(shops.some(shop => {
        const day = nextCollection(shop.hours, { holidays, cutoffMins: Math.max(minutes, cutoffMins) });
        return day?.offset === 0 && day.from === null;
      }));
      refresh();
      timer = setInterval(refresh, 60000);
    }).catch(() => {});
    return () => { cancelled = true; clearInterval(timer); };
  }, [shops, holidays, cutoffMins, minutes]);
  const { short, label } = expressLabel(lang, minutes, open);
  return <span><strong>{short}</strong> · {label}</span>;
}
