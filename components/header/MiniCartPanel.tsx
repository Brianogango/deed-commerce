"use client";

import Link from "@/components/StoreLink";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { useText } from "@/components/LangProvider";

interface Item {
  id: string;
  name: string;
  detail: string;
  href: string;
  price: number;
  image: string | null;
}
interface Summary {
  items: Item[];
  count: number;
  total: number;
  withVat?: number;
}

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

/** The panel itself, loaded on the first add (see MiniCart.tsx). */
export default function MiniCartPanel({ icons, first }: { icons: { check: ReactNode; close: ReactNode }; first: string[] | null }) {
  const t = useText({
    en: { title: "Added to your cart", items: (n: number) => `${n} ${n === 1 ? "item" : "items"} in your cart`, total: "Subtotal excl. VAT", inclusive: "incl. VAT", checkout: "Checkout", view: "View cart", keep: "Continue shopping", close: "Close" },
    sw: { title: "Imeongezwa kwenye kikapu", items: (n: number) => `Bidhaa ${n} kwenye kikapu`, total: "Jumla bila VAT", inclusive: "pamoja na VAT", checkout: "Lipa sasa", view: "Ona kikapu", keep: "Endelea kununua", close: "Funga" },
  });
  const [data, setData] = useState<Summary | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const show = (added: string[]) => {
      back.current = document.activeElement as HTMLElement | null;
      const ids = added.filter(Boolean).join(",");
      fetch(`/api/cart/summary${ids ? `?ids=${encodeURIComponent(ids)}` : ""}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: Summary | null) => d && d.count > 0 && setData(d))
        .catch(() => {});
    };
    const onAdd = (e: Event) => {
      const detail = (e as CustomEvent<{ added?: string[]; quiet?: boolean }>).detail ?? {};
      if (!detail.quiet) show(detail.added ?? []);
    };
    if (first) show(first);
    window.addEventListener("deed:cart", onAdd);
    return () => window.removeEventListener("deed:cart", onAdd);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = () => {
    setData(null);
    back.current?.focus?.();
  };

  useEffect(() => {
    if (!data) return;
    panel.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    const onClick = (e: MouseEvent) => {
      if (panel.current && !panel.current.contains(e.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [data]);

  if (!data) return null;
  return (
    <div className="mini-cart" role="dialog" aria-modal="false" aria-labelledby="mini-cart-title" ref={panel}>
      <div className="mini-cart-head">
        <p id="mini-cart-title" className="mini-cart-title">
          <span className="mini-cart-tick">{icons.check}</span> {t.title}
        </p>
        <button type="button" className="mini-cart-x" aria-label={t.close} onClick={close}>
          {icons.close}
        </button>
      </div>
      {data.items.length ? (
        <ul className="mini-cart-items">
          {data.items.map((i) => (
            <li key={i.id}>
              <span className="mini-cart-img">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {i.image ? <img onError={(e) => { e.currentTarget.hidden = true; }} src={i.image} alt="" width={64} height={52} /> : null}
              </span>
              <span className="mini-cart-name">
                <Link href={i.href} onClick={close}>
                  {i.name}
                </Link>
                {i.detail ? <span className="t-small t-muted">{i.detail}</span> : null}
              </span>
              <strong className="mini-cart-price">KES {KES.format(i.price)}</strong>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mini-cart-total">
        <span>
          {t.total} · {t.items(data.count)}
        </span>
        <strong>KES {KES.format(data.total)}</strong>
      </p>
      {data.withVat != null && <p className="t-small mini-vat">KES {KES.format(data.withVat)} {t.inclusive}</p>}
      <div className="mini-cart-actions">
        <Link href="/checkout" className="btn btn-primary btn-block" data-autofocus onClick={() => setData(null)}>
          {t.checkout}
        </Link>
        <Link href="/cart" className="btn btn-outline btn-block" onClick={() => setData(null)}>
          {t.view}
        </Link>
      </div>
      <button type="button" className="link-plain text-link mini-cart-keep" onClick={close}>
        {t.keep}
      </button>
    </div>
  );
}
