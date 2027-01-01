"use client";

import Link from "@/components/StoreLink";
import { type ReactNode, useEffect, useState } from "react";

import { useText } from "@/components/LangProvider";
import { readLocalSaved, writeLocalSaved } from "@/lib/saved-local";

interface Row {
  id: string;
  name: string;
  specs: string;
  href: string;
  price: number;
  available: boolean;
}

const KES = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

/**
 * Saved items for a guest (A3.11): the hearts they tapped, kept in this browser. Signing in moves
 * them to the account, where they're kept on every device and can send a price-drop SMS.
 */
export function GuestSaved({ heart }: { heart: ReactNode }) {
  const t = useText({
    en: {
      title: "Saved",
      empty: "Tap the heart on anything you like and it shows here.",
      kept: "Saved in this browser only.",
      signIn: "Sign in to keep them",
      why: "Signing in keeps your saved items on every device, and we can text you when a price drops.",
      remove: "Remove",
      sold: "Sold out",
      browse: "Browse laptops",
    },
    sw: {
      title: "Vilivyohifadhiwa",
      empty: "Gusa moyo kwenye chochote unachopenda nacho kitaonekana hapa.",
      kept: "Vimehifadhiwa kwenye kivinjari hiki tu.",
      signIn: "Ingia uvihifadhi",
      why: "Ukiingia, vitu ulivyohifadhi vinapatikana kwenye kila kifaa, na tunaweza kukutumia SMS bei ikishuka.",
      remove: "Ondoa",
      sold: "Imeisha",
      browse: "Tazama laptop",
    },
  });
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    const ids = readLocalSaved();
    if (!ids.length) {
      setRows([]);
      return;
    }
    fetch(`/api/products/summary?all=1&ids=${encodeURIComponent(ids.join(","))}`)
      .then((r) => r.json())
      .then((j: { data: Row[] }) => setRows(j.data))
      .catch(() => setRows([]));
  }, []);

  const remove = (id: string) => {
    writeLocalSaved(readLocalSaved().filter((x) => x !== id));
    setRows((r) => (r ?? []).filter((x) => x.id !== id));
  };

  return (
    <div className="container">
      <div className="card" style={{ maxWidth: 720, padding: 24, margin: "24px 0" }}>
        <h1 className="t-h3">{t.title}</h1>
        {rows === null ? null : rows.length ? (
          <>
            <p className="t-small t-muted">{t.kept}</p>
            <ul className="saved-list">
              {rows.map((r) => (
                <li key={r.id} className="saved-row">
                  <span className="saved-icon" aria-hidden="true">
                    {heart}
                  </span>
                  <span className="saved-text">
                    <Link href={r.href}>
                      <strong>{r.name}</strong>
                    </Link>
                    <span className="t-small t-muted">
                      KES {KES.format(r.price)} · {r.available ? r.specs : t.sold}
                    </span>
                  </span>
                  <button type="button" className="text-link link-plain" onClick={() => remove(r.id)}>
                    {t.remove}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="state" style={{ padding: "24px 0" }}>
            <div className="state-mark">{heart}</div>
            <p>{t.empty}</p>
            <Link href="/c/laptops" className="btn btn-outline">
              {t.browse}
            </Link>
          </div>
        )}
        <div className="stack-3" style={{ marginTop: 20, paddingTop: 16, borderTop: "1px solid var(--line)" }}>
          <p className="t-small">{t.why}</p>
          <Link href="/sign-in?next=/account/saved" className="btn btn-primary">
            {t.signIn}
          </Link>
        </div>
      </div>
    </div>
  );
}
