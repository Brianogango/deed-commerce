import type { Metadata } from "next";
import Link from "next/link";

import { CompareSync } from "@/components/compare/CompareSync";
import { CompareAdd } from "@/components/compare/CompareAdd";
import { ProductImage } from "@/components/ProductImage";
import { activeCampaign, availability, conditionLabel, currentPrice, discountPct, productHref } from "@/lib/catalog";
import { getProduct } from "@/lib/erp/client";
import type { Product } from "@/lib/erp/types";
import { formatKes } from "@/lib/format";
import { CURRENT_PHASE } from "@/lib/site";

export const metadata: Metadata = { title: "Compare", robots: { index: false } };

const DEPT_NOUN: Record<string, string> = { laptops: "laptops", "desktops-monitors": "desktops and monitors", "printers-scanners": "printers", networking: "networking", "cctv-security": "security kits" };

/**
 * Compare (A1.10): up to four products side by side. Rows that differ are
 * shaded; "Show differences only" hides the rest (CSS only). Deal prices and
 * availability use the same labels as the listing.
 */
export default async function ComparePage({ searchParams }: PageProps<"/[lang]/compare">) {
  const raw = (await searchParams).ids;
  const ids = [...new Set((typeof raw === "string" ? raw : "").split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 4);
  const products = (await Promise.all(ids.map((id) => getProduct(id).catch(() => null)))).filter((p): p is Product => Boolean(p));
  const now = Date.now();

  if (!products.length) {
    return (
      <div className="container" style={{ padding: "40px 0" }}>
        <p className="eyebrow">Compare</p>
        <h1 className="t-h1">Nothing to compare yet</h1>
        <p className="t-body2">Choose &ldquo;Compare&rdquo; on up to four product pages, then come back here.</p>
        <Link href="/c/laptops" className="btn btn-secondary" style={{ marginTop: 16 }}>
          Shop laptops
        </Link>
      </div>
    );
  }

  const depts = new Set(products.map((p) => p.departmentSlug));
  const noun = depts.size === 1 ? (DEPT_NOUN[[...depts][0]!] ?? "products") : "products";
  const specLabels = [...new Set(products.flatMap((p) => p.specs.map((s) => s.label)))];
  const rows: { label: string; cells: React.ReactNode[]; keys: string[] }[] = [
    {
      label: "Price",
      keys: products.map((p) => String(currentPrice(p, now))),
      cells: products.map((p) => {
        const deal = activeCampaign(p, now);
        return (
          <span key={p.id} className="compare-price">
            {formatKes(currentPrice(p, now))} {deal ? <span className="badge badge-deal">−{discountPct(deal)}%</span> : null}
          </span>
        );
      }),
    },
    { label: products.some((p) => p.unit) ? "Grade" : "Condition", keys: products.map((p) => p.unit?.passport.grade ?? conditionLabel(p)), cells: products.map((p) => p.unit?.passport.grade ?? conditionLabel(p)) },
    ...specLabels.map((label) => {
      const vals = products.map((p) => p.specs.find((s) => s.label === label)?.value ?? "—");
      return { label, keys: vals, cells: vals };
    }),
    ...(products.some((p) => p.unit)
      ? [(() => {
          const vals = products.map((p) => (p.unit ? `${p.unit.passport.batteryHealthPct}%` : "—"));
          return { label: "Battery health", keys: vals, cells: vals };
        })()]
      : []),
    { label: "Warranty", keys: products.map((p) => `${p.warranty.months}`), cells: products.map((p) => (p.warranty.months ? `${p.warranty.months} months` : "None")) },
    {
      label: "Availability",
      keys: products.map((p) => availability(p).short),
      cells: products.map((p) => {
        const a = availability(p);
        return (
          <span key={p.id} className={`stock stock-${a.tone}`}>
            {a.short}
          </span>
        );
      }),
    },
  ];

  return (
    <div className="container compare">
      <CompareSync ids={products.map((p) => p.id)} />
      <div className="section-head">
        <div>
          <p className="eyebrow">Compare</p>
          <h1 className="t-h1">
            Compare {noun} · {products.length}
          </h1>
        </div>
        <label className="diff-toggle">
          <input type="checkbox" id="diff-only" /> Show differences only
        </label>
      </div>
      <div className="table-wrap card">
        <table className="table compare-table">
          <thead>
            <tr>
              <td />
              {products.map((p) => (
                <th key={p.id} scope="col">
                  <Link href={productHref(p)} className="compare-head">
                    <span className="compare-well">
                      <ProductImage product={p} sizes="200px" />
                    </span>
                    <strong>{p.unit ? p.name.split(" — ")[0] : p.name}</strong>
                  </Link>
                  {CURRENT_PHASE >= 2 && availability(p).orderable && (p.mode === "deed_renewed" || p.mode === "new_stocked") ? (
                    <CompareAdd productId={p.id} />
                  ) : null}
                  {products.length > 1 ? (
                    <Link className="t-small link-plain compare-remove" href={`/compare?ids=${products.filter((x) => x.id !== p.id).map((x) => encodeURIComponent(x.id)).join(",")}`}>
                      Remove
                    </Link>
                  ) : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const differs = new Set(r.keys).size > 1;
              return (
                <tr key={r.label} className={differs ? "differs" : "same"}>
                  <th scope="row">{r.label}</th>
                  {r.cells.map((c, i) => (
                    <td key={products[i]!.id}>{c}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
