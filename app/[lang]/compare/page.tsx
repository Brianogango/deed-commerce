import { termText } from "@/lib/term";
import type { Metadata } from "next";
import Link from "next/link";

import { CompareRestore } from "@/components/compare/CompareRestore";
import { CompareSync } from "@/components/compare/CompareSync";
import { CompareAdd } from "@/components/compare/CompareAdd";
import { ProductImage } from "@/components/ProductImage";
import { activeCampaign, availability, conditionLabel, currentPrice, discountPct, modelKey, productHref } from "@/lib/catalog";
import { getProduct, getProducts } from "@/lib/erp/client";
import { specsFromName as fromName } from "@/lib/facets";
import { whatsappLink } from "@/lib/site";
import type { Product } from "@/lib/erp/types";
import { formatKes } from "@/lib/format";
import { CURRENT_PHASE } from "@/lib/site";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Compare",
    nothing: "Nothing to compare yet",
    nothingText: "Choose “Compare” on up to four product pages, then come back here.",
    shop: "Shop laptops",
    nouns: { laptops: "laptops", "desktops-monitors": "desktops and monitors", "printers-scanners": "printers", networking: "networking", "cctv-security": "security kits", "parts-accessories": "accessories", software: "software" } as Record<string, string>,
    products: "products",
    heading: (noun: string, n: number) => `Compare ${noun} · ${n}`,
    diffOnly: "Show differences only",
    remove: "Remove",
    price: "Price",
    grade: "Grade",
    condition: "Condition",
    battery: "Battery health",
    warranty: "Warranty",
    months: (n: number) => termText(n),
    none: "None",
    availability: "Availability",
    checks: "Checks passed",
    checksOf: (a: number, b: number) => `${a} of ${b}`,
    cycles: "Battery charge cycles",
    processor: "Processor",
    memory: "Memory",
    storage: "Storage",
    screen: "Screen",
    mixed: (kinds: string) => `These are different kinds of product (${kinds}), so most rows won't line up.`,
    onlyKind: (noun: string) => `Compare only the ${noun}`,
    otherUnits: (n: number) => `${n} more of this model in stock ›`,
    askBack: "Ask when it's back ›",
    askBackText: (name: string) => `Hello Deed, please tell me when the ${name} is back in stock.`,
    restoring: "Loading your compare list…",
  },
  sw: {
    title: "Linganisha",
    nothing: "Bado hakuna cha kulinganisha",
    nothingText: "Chagua “Linganisha” kwenye kurasa za bidhaa hadi nne, kisha urudi hapa.",
    shop: "Nunua laptop",
    nouns: { laptops: "laptop", "desktops-monitors": "kompyuta za mezani na skrini", "printers-scanners": "printa", networking: "vifaa vya mtandao", "cctv-security": "vifaa vya usalama", "parts-accessories": "vifaa vya ziada", software: "programu" } as Record<string, string>,
    products: "bidhaa",
    heading: (noun: string, n: number) => `Linganisha ${noun} · ${n}`,
    diffOnly: "Onyesha tofauti tu",
    remove: "Ondoa",
    price: "Bei",
    grade: "Daraja",
    condition: "Hali",
    battery: "Afya ya betri",
    warranty: "Dhamana",
    months: (n: number) => termText(n, "sw"),
    none: "Hakuna",
    availability: "Upatikanaji",
    checks: "Vipimo vilivyofaulu",
    checksOf: (a: number, b: number) => `${a} kati ya ${b}`,
    cycles: "Mizunguko ya kuchaji betri",
    processor: "Prosesa",
    memory: "RAM",
    storage: "Hifadhi",
    screen: "Skrini",
    mixed: (kinds: string) => `Hizi ni bidhaa za aina tofauti (${kinds}), kwa hivyo safu nyingi hazitalingana.`,
    onlyKind: (noun: string) => `Linganisha ${noun} pekee`,
    otherUnits: (n: number) => `Vingine ${n} vya modeli hii vipo ›`,
    askBack: "Uliza ikirudi ›",
    askBackText: (name: string) => `Habari Deed, tafadhali niambie ${name} ikirudi.`,
    restoring: "Tunapakia orodha yako ya kulinganisha…",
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
        {/* Arriving without a list in the address (a bookmark, Back, typing /compare): the browser's saved list is used. */}
        {ids.length ? null : <CompareRestore />}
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
  const deptKinds = [...depts].map((d) => DEPT_NOUN[d] ?? d);
  const mainDept = [...depts].sort((a, b) => products.filter((p) => p.departmentSlug === b).length - products.filter((p) => p.departmentSlug === a).length)[0]!;
  const all = products.some((p) => !availability(p).orderable && p.mode === "deed_renewed") ? await getProducts() : [];

  // The specs that matter most, in a fixed order: from the spec sheet, then the filter attributes, then the
  // product's own name ("HP EliteBook 830 G8 — Core i5, 16 GB, 512 GB"), so a missing sheet doesn't show "—".
  const MAIN = [
    { key: "processor", label: t.processor, find: (p: Product) => fromName(p).processor },
    { key: "memory", label: t.memory, find: (p: Product) => fromName(p).memory },
    { key: "storage", label: t.storage, find: (p: Product) => fromName(p).storage },
    { key: "screen", label: t.screen, find: (p: Product) => fromName(p).screen },
  ];
  // The ERP's labels vary ("CPU", "RAM", "SSD"), and a blank is sometimes typed as "-" or "N/A": those count as missing.
  const ALIASES: Record<string, string[]> = {
    processor: ["processor", "cpu", "chip", "processor type"],
    memory: ["memory", "ram", "memory size", "ram size"],
    storage: ["storage", "ssd", "hdd", "hard disk", "hard drive", "disk", "storage capacity"],
    screen: ["screen", "screen size", "display", "display size"],
  };
  const real = (v: string | undefined) => (v && !/^\s*(-+|—|–|n\/?a|none|null|unknown|tbc|\?)?\s*$/i.test(v) ? v.trim() : undefined);
  const specOf = (p: Product, key: string) => {
    const names = ALIASES[key] ?? [key];
    const hit = (label: string) => names.includes(label.toLowerCase().trim());
    return real(p.specs.find((s) => hit(s.label) && real(s.value))?.value) ?? real(Object.entries(p.attributes).find(([k, v]) => hit(k.replace(/[-_]/g, " ")) && real(v))?.[1]);
  };
  const mainRows = MAIN.flatMap((m) => {
    const vals = products.map((p) => specOf(p, m.key) ?? m.find(p) ?? "—");
    return vals.every((v) => v === "—") ? [] : [{ label: m.label, keys: vals, cells: vals }];
  });
  const specLabels = [...new Set(products.flatMap((p) => p.specs.map((s) => s.label)))].filter((l) => !Object.values(ALIASES).some((names) => names.includes(l.toLowerCase().trim())));
  const renewed = products.some((p) => p.unit);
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
    { label: t.condition, keys: products.map((p) => conditionLabel(p)), cells: products.map((p) => conditionLabel(p, lang)) },
    // For renewed laptops these are what buyers compare first: grade, battery and the bench checks (§3).
    ...(renewed
      ? [
          (() => {
            const vals = products.map((p) => (p.unit ? `${t.grade} ${p.unit.passport.grade}` : "—"));
            return { label: t.grade, keys: vals, cells: products.map((p, i) => (p.unit ? <span key={p.id} className={`badge ${p.unit.passport.grade === "A" ? "badge-grade-a" : "badge-grade"}`}>{vals[i]}</span> : "—")) };
          })(),
          (() => {
            const vals = products.map((p) => (p.unit ? `${p.unit.passport.batteryHealthPct}%` : "—"));
            return { label: t.battery, keys: vals, cells: vals };
          })(),
          (() => {
            const vals = products.map((p) => {
              const c = p.unit?.passport.checks;
              return c?.length ? t.checksOf(c.filter((x) => x.passed).length, c.length) : "—";
            });
            return { label: t.checks, keys: vals, cells: vals };
          })(),
          ...(products.some((p) => p.unit?.passport.batteryCycles != null)
            ? [(() => {
                const vals = products.map((p) => (p.unit?.passport.batteryCycles != null ? String(p.unit.passport.batteryCycles) : "—"));
                return { label: t.cycles, keys: vals, cells: vals };
              })()]
            : []),
        ]
      : []),
    ...mainRows,
    ...specLabels.map((label) => {
      const vals = products.map((p) => p.specs.find((s) => s.label === label)?.value ?? "—");
      return { label, keys: vals, cells: vals };
    }),
    { label: t.warranty, keys: products.map((p) => `${p.warranty.months}`), cells: products.map((p) => (p.warranty.months ? t.months(p.warranty.months) : t.none)) },
    {
      label: t.availability,
      keys: products.map((p) => availability(p).short),
      cells: products.map((p) => {
        const a = availability(p, lang);
        if (a.orderable) return <span key={p.id} className={`stock stock-${a.tone}`}>{a.short}</span>;
        // Sold out: somewhere to go next, not just a label. Other tested units of the same model, else ask on WhatsApp.
        const others = p.mode === "deed_renewed" ? all.filter((x) => x.id !== p.id && modelKey(x) === modelKey(p) && availability(x).orderable) : [];
        const name = p.unit ? p.name.split(" — ")[0]! : p.name;
        return (
          <span key={p.id} className="compare-sold">
            <span className={`stock stock-${a.tone}`}>{a.short}</span>
            {others.length ? (
              <Link href={productHref(others.sort((x, y) => currentPrice(x, now) - currentPrice(y, now))[0]!)} className="t-small">
                {t.otherUnits(others.length)}
              </Link>
            ) : (
              <a href={whatsappLink(t.askBackText(name))} className="t-small" target="_blank" rel="noopener noreferrer">
                {t.askBack}
              </a>
            )}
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
      {depts.size > 1 ? (
        <p className="compare-mixed notice notice-warning" role="note">
          {t.mixed(deptKinds.join(", "))}{" "}
          <Link href={`/compare?ids=${products.filter((p) => p.departmentSlug === mainDept).map((p) => encodeURIComponent(p.id)).join(",")}`}>{t.onlyKind(DEPT_NOUN[mainDept] ?? t.products)} ›</Link>
        </p>
      ) : null}
      <div className="table-wrap card">
        <table className={`table compare-table compare-cols-${products.length}`}>
          <colgroup>
            <col className="compare-label-col" />
            {products.map((p) => (
              <col key={p.id} />
            ))}
          </colgroup>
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
