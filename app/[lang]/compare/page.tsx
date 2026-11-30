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
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

const T = texts({
  en: {
    title: "Compare",
    nothing: "Nothing to compare yet",
    nothingText: "Choose “Compare” on up to four product pages, then come back here.",
    shop: "Shop laptops",
    nouns: { laptops: "laptops", "desktops-monitors": "desktops and monitors", "printers-scanners": "printers", networking: "networking", "cctv-security": "security kits" } as Record<string, string>,
    products: "products",
    heading: (noun: string, n: number) => `Compare ${noun} · ${n}`,
    diffOnly: "Show differences only",
    remove: "Remove",
    price: "Price",
    grade: "Grade",
    condition: "Condition",
    battery: "Battery health",
    warranty: "Warranty",
    months: (n: number) => `${n} months`,
    none: "None",
    availability: "Availability",
  },
  sw: {
    title: "Linganisha",
    nothing: "Bado hakuna cha kulinganisha",
    nothingText: "Chagua “Linganisha” kwenye kurasa za bidhaa hadi nne, kisha urudi hapa.",
    shop: "Nunua laptop",
    nouns: { laptops: "laptop", "desktops-monitors": "kompyuta za mezani na skrini", "printers-scanners": "printa", networking: "vifaa vya mtandao", "cctv-security": "vifaa vya usalama" } as Record<string, string>,
    products: "bidhaa",
    heading: (noun: string, n: number) => `Linganisha ${noun} · ${n}`,
    diffOnly: "Onyesha tofauti tu",
    remove: "Ondoa",
    price: "Bei",
    grade: "Daraja",
    condition: "Hali",
    battery: "Afya ya betri",
    warranty: "Dhamana",
    months: (n: number) => `Miezi ${n}`,
    none: "Hakuna",
    availability: "Upatikanaji",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/compare">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/**
 * Compare (A1.10): up to four products side by side. Rows that differ are
 * shaded; "Show differences only" hides the rest (CSS only). Deal prices and
 * availability use the same labels as the listing.
 */
export default async function ComparePage({ params, searchParams }: PageProps<"/[lang]/compare">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const DEPT_NOUN = t.nouns;
  const raw = (await searchParams).ids;
  const ids = [...new Set((typeof raw === "string" ? raw : "").split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 4);
  const products = (await Promise.all(ids.map((id) => getProduct(id).catch(() => null)))).filter((p): p is Product => Boolean(p));
  const now = Date.now();

  if (!products.length) {
    return (
      <div className="container" style={{ padding: "40px 0" }}>
        <p className="eyebrow">{t.title}</p>
        <h1 className="t-h1">{t.nothing}</h1>
        <p className="t-body2">{t.nothingText}</p>
        <Link href="/c/laptops" className="btn btn-secondary" style={{ marginTop: 16 }}>
          {t.shop}
        </Link>
      </div>
    );
  }

  const depts = new Set(products.map((p) => p.departmentSlug));
  const noun = depts.size === 1 ? (DEPT_NOUN[[...depts][0]!] ?? t.products) : t.products;
  const specLabels = [...new Set(products.flatMap((p) => p.specs.map((s) => s.label)))];
  const rows: { label: string; cells: React.ReactNode[]; keys: string[] }[] = [
    {
      label: t.price,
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
    { label: products.some((p) => p.unit) ? t.grade : t.condition, keys: products.map((p) => p.unit?.passport.grade ?? conditionLabel(p)), cells: products.map((p) => p.unit?.passport.grade ?? conditionLabel(p, lang)) },
    ...specLabels.map((label) => {
      const vals = products.map((p) => p.specs.find((s) => s.label === label)?.value ?? "—");
      return { label, keys: vals, cells: vals };
    }),
    ...(products.some((p) => p.unit)
      ? [(() => {
          const vals = products.map((p) => (p.unit ? `${p.unit.passport.batteryHealthPct}%` : "—"));
          return { label: t.battery, keys: vals, cells: vals };
        })()]
      : []),
    { label: t.warranty, keys: products.map((p) => `${p.warranty.months}`), cells: products.map((p) => (p.warranty.months ? t.months(p.warranty.months) : t.none)) },
    {
      label: t.availability,
      keys: products.map((p) => availability(p).short),
      cells: products.map((p) => {
        const a = availability(p, lang);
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
          <p className="eyebrow">{t.title}</p>
          <h1 className="t-h1">{t.heading(noun, products.length)}</h1>
        </div>
        <label className="diff-toggle">
          <input type="checkbox" id="diff-only" /> {t.diffOnly}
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
                      {t.remove}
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
