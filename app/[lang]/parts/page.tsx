import type { Metadata } from "next";
import Link from "@/components/StoreLink";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { QuickAdd } from "@/components/QuickAdd";
import { availability, currentPrice, productHref } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import { findModel, type Fit, fitsFor, listModels, lookupPart, type MachineModel, PART_TYPES, type PartType } from "@/lib/erp/parts";
import type { Product } from "@/lib/erp/types";
import { formatKes } from "@/lib/format";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { CURRENT_PHASE, whatsappLink } from "@/lib/site";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Parts finder: find parts for your laptop",
    description: "Find memory, SSDs, batteries, chargers, screens and keyboards that fit your laptop, by model or part number, with compatibility stated for every part.",
    crumb: "Parts finder",
    eyebrow: "Parts finder",
    h1: "Find parts for your machine",
    model: "Your model",
    modelPh: "e.g. Lenovo ThinkPad T14 Gen 1",
    pn: "Or part number / FRU",
    pnPh: "e.g. 5B10W13930",
    find: "Find parts",
    types: { battery: "Batteries", memory: "Memory", storage: "Storage", charger: "Chargers", screen: "Screens", keyboard: "Keyboards" } as Record<PartType, string>,
    type1: { battery: "Battery", memory: "Memory", storage: "Storage", charger: "Charger", screen: "Screen", keyboard: "Keyboard" } as Record<PartType, string>,
    all: "All parts",
    cols: { part: "Part", type: "Type", condition: "Condition", fits: (m: string) => `Fits your ${m}`, price: "Price" },
    newCond: "New",
    refurb: "Refurbished",
    compatible: "Compatible",
    works: "Works",
    incompatible: "Not compatible",
    reason: {
      free_slots: (v: string | number) => `${v} free ${v === 1 ? "slot" : "slots"}`,
      max_total: (v: string | number) => `max ${v} GB total`,
      runs_at: (v: string | number) => `runs at ${v}`,
      fitted_free: () => "fitted free",
      needs: (v: string | number) => `needs ${v}`,
      too_big: (v: string | number) => `max ${v} GB`,
      low_power: (v: string | number) => `charges slowly; needs ${v} W`,
    },
    popular: "Machines we have parts rules for",
    pick: "Choose your model, or enter the part number printed on the old part (the FRU on a Lenovo label).",
    unknown: (q: string) => `We don't have parts rules for “${q}” yet.`,
    unknownHelp: "Send us the model on WhatsApp and we'll tell you what fits.",
    browse: "Browse all parts",
    pnFound: (pn: string) => `Part ${pn}`,
    pnFits: "Fits",
    pnNone: (pn: string) => `We can't find part number “${pn}”.`,
    showFor: (m: string) => `Parts for the ${m} ›`,
    notSure: "Not sure?",
    fitting: "Our technicians can fit it for you when you buy, or message us before you order.",
    ask: "Ask on WhatsApp",
    none: "No parts of this kind in the rules for this model yet.",
  },
  sw: {
    title: "Tafuta vipuri vya laptop yako",
    description: "Tafuta memory, SSD, betri, chaja, skrini na kibodi zinazofaa laptop yako, kwa modeli au namba ya kipuri, ikielezwa kama kila kipuri kinafaa.",
    crumb: "Tafuta vipuri",
    eyebrow: "Tafuta vipuri",
    h1: "Tafuta vipuri vya mashine yako",
    model: "Modeli yako",
    modelPh: "mf. Lenovo ThinkPad T14 Gen 1",
    pn: "Au namba ya kipuri / FRU",
    pnPh: "mf. 5B10W13930",
    find: "Tafuta vipuri",
    types: { battery: "Betri", memory: "Memory", storage: "Hifadhi", charger: "Chaja", screen: "Skrini", keyboard: "Kibodi" } as Record<PartType, string>,
    type1: { battery: "Betri", memory: "Memory", storage: "Hifadhi", charger: "Chaja", screen: "Skrini", keyboard: "Kibodi" } as Record<PartType, string>,
    all: "Vipuri vyote",
    cols: { part: "Kipuri", type: "Aina", condition: "Hali", fits: (m: string) => `Kinafaa ${m} yako?`, price: "Bei" },
    newCond: "Mpya",
    refurb: "Kilichopimwa upya",
    compatible: "Kinafaa",
    works: "Kinafanya kazi",
    incompatible: "Hakifai",
    reason: {
      free_slots: (v: string | number) => `nafasi ${v} iko wazi`,
      max_total: (v: string | number) => `jumla isizidi GB ${v}`,
      runs_at: (v: string | number) => `kwa kasi ya ${v}`,
      fitted_free: () => "tunakifunga bure",
      needs: (v: string | number) => `inahitaji ${v}`,
      too_big: (v: string | number) => `isizidi GB ${v}`,
      low_power: (v: string | number) => `inachaji polepole; inahitaji W ${v}`,
    },
    popular: "Mashine tulizo na kanuni zake za vipuri",
    pick: "Chagua modeli yako, au weka namba iliyoandikwa kwenye kipuri cha zamani (FRU kwenye lebo ya Lenovo).",
    unknown: (q: string) => `Bado hatuna kanuni za vipuri za “${q}”.`,
    unknownHelp: "Tutumie modeli kwa WhatsApp tutakuambia kinachofaa.",
    browse: "Angalia vipuri vyote",
    pnFound: (pn: string) => `Kipuri ${pn}`,
    pnFits: "Kinafaa",
    pnNone: (pn: string) => `Hatuoni namba ya kipuri “${pn}”.`,
    showFor: (m: string) => `Vipuri vya ${m} ›`,
    notSure: "Huna uhakika?",
    fitting: "Mafundi wetu wanaweza kukifunga ukinunua, au tutumie ujumbe kabla ya kuagiza.",
    ask: "Uliza kwa WhatsApp",
    none: "Bado hakuna vipuri vya aina hii kwenye kanuni za modeli hii.",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/parts">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, description: T[lang].description, ...pageMeta(lang, "/parts") };
}

type Text = (typeof T)["en"];

function FitChip({ fit, t }: { fit: Fit; t: Text }) {
  const why = fit.reason && fit.value !== undefined ? t.reason[fit.reason](fit.value) : fit.reason === "fitted_free" ? t.reason.fitted_free() : "";
  if (fit.status === "incompatible")
    return (
      <span className="fit fit-no">
        <span className="status-chip tone-error">{t.incompatible}</span>
        {why ? <span className="t-small t-muted"> {why}</span> : null}
      </span>
    );
  return <span className={`fit ${fit.status === "works" ? "fit-works" : "fit-yes"}`}>{fit.status === "works" ? `${t.works}${why ? `, ${why}` : ""}` : `${t.compatible}${why ? ` · ${why}` : ""}`}</span>;
}

const short = (m: MachineModel) => m.name.replace(new RegExp(`^${m.brand}\\s+`), "");

/**
 * Parts finder (A1.13): by machine model or by part number / FRU. Every part
 * in the rules is listed with what the rules say, including the ones that
 * don't fit, so nobody buys the wrong memory by guessing.
 */
export default async function PartsPage({ params, searchParams }: PageProps<"/[lang]/parts">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const sp = await searchParams;
  const q = typeof sp.model === "string" ? sp.model.trim().slice(0, 100) : "";
  const pn = typeof sp.pn === "string" ? sp.pn.trim().slice(0, 40) : "";
  const type = typeof sp.type === "string" && (PART_TYPES as readonly string[]).includes(sp.type) ? (sp.type as PartType) : undefined;
  const [models, products] = await Promise.all([listModels().catch(() => []), getProducts().catch(() => [] as Product[])]);
  const byId = new Map(products.map((p) => [p.id, p]));
  const model = q ? findModel(models, q) : undefined;
  const result = model ? await fitsFor(model.slug).catch(() => null) : null;
  const found = pn && !q ? await lookupPart(pn).catch(() => null) : null;
  const order = { compatible: 0, works: 1, incompatible: 2 };
  const rows = (result?.parts ?? [])
    .map((r) => ({ ...r, product: byId.get(r.productId) }))
    .filter((r): r is typeof r & { product: Product } => Boolean(r.product) && (!type || r.type === type))
    .sort((a, b) => order[a.fit.status] - order[b.fit.status]);
  const condition = (p: Product) => (/refurb/i.test(p.attributes.condition ?? "") ? t.refurb : t.newCond);
  const href = (x: { model?: string; type?: PartType }) => `/parts?${new URLSearchParams(Object.entries(x).filter((e): e is [string, string] => Boolean(e[1])))}`;
  const commerce = CURRENT_PHASE >= 2;

  return (
    <div className="container">
      <Breadcrumbs items={[{ name: t.crumb, href: "/parts" }]} />
      <p className="eyebrow">{t.eyebrow}</p>
      <h1 className="t-h1" style={{ margin: "6px 0 16px" }}>
        {t.h1}
      </h1>
      <form action="/parts" className="card parts-search">
        <div className="field">
          <label htmlFor="parts-model">{t.model}</label>
          <label className="search-field">
            <Icon name="magnifying-glass" />
            <input id="parts-model" name="model" list="parts-models" defaultValue={model?.name ?? q} placeholder={t.modelPh} autoComplete="off" />
          </label>
          <datalist id="parts-models">
            {models.map((m) => (
              <option key={m.slug} value={m.name} />
            ))}
          </datalist>
        </div>
        <div className="field">
          <label htmlFor="parts-pn">{t.pn}</label>
          <input id="parts-pn" name="pn" defaultValue={pn} placeholder={t.pnPh} autoCapitalize="characters" />
        </div>
        <button type="submit" className="btn btn-primary">
          {t.find}
        </button>
      </form>

      {model ? (
        <>
          <nav className="chips" aria-label={t.cols.type} style={{ margin: "16px 0" }}>
            <Link href={href({ model: model.slug })} className={`chip chip-sm${!type ? " is-selected" : ""}`} aria-current={!type ? "page" : undefined}>
              {t.all}
            </Link>
            {PART_TYPES.map((x) => (
              <Link key={x} href={href({ model: model.slug, type: x })} className={`chip chip-sm${type === x ? " is-selected" : ""}`} aria-current={type === x ? "page" : undefined}>
                {t.types[x]}
              </Link>
            ))}
          </nav>
          {rows.length ? (
            <div className="card parts-wrap">
              <table className="table parts-table">
                <thead>
                  <tr>
                    <th scope="col">{t.cols.part}</th>
                    <th scope="col">{t.cols.type}</th>
                    <th scope="col">{t.cols.condition}</th>
                    <th scope="col">{t.cols.fits(short(model))}</th>
                    <th scope="col">{t.cols.price}</th>
                    <th scope="col">
                      <span className="visually-hidden">{t.cols.price}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ product: p, type: pt, fit }) => {
                    const buyable = fit.status !== "incompatible" && availability(p, lang).orderable;
                    return (
                      <tr key={p.id} className={fit.status === "incompatible" ? "is-unfit" : ""}>
                        <th scope="row">
                          <Link href={productHref(p)}>{p.name}</Link>
                        </th>
                        <td data-label={t.cols.type}>{t.type1[pt]}</td>
                        <td data-label={t.cols.condition}>{condition(p)}</td>
                        <td data-label={t.cols.fits(short(model))}>
                          <FitChip fit={fit} t={t} />
                        </td>
                        <td data-label={t.cols.price}>{fit.status === "incompatible" ? "—" : <strong>{formatKes(currentPrice(p))}</strong>}</td>
                        <td className="parts-add">{buyable && commerce ? <QuickAdd productId={p.id} name={p.name} cartIcon={<Icon name="cart-shopping" />} doneIcon={<Icon name="check" />} /> : null}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="t-body2">{t.none}</p>
          )}
        </>
      ) : q ? (
        <div className="notice notice-warning" style={{ marginTop: 16 }}>
          <span>
            {t.unknown(q)} {t.unknownHelp}{" "}
            <a href={whatsappLink(`Hello Deed, which parts fit my ${q}?`)} rel="noopener">
              {t.ask}
            </a>{" "}
            · <Link href="/c/parts-accessories">{t.browse}</Link>
          </span>
        </div>
      ) : pn ? (
        found && byId.get(found.productId) ? (
          <div className="card parts-found">
            <p className="eyebrow">{t.pnFound(pn.toUpperCase())}</p>
            <h2 className="t-h3">
              <Link href={productHref(byId.get(found.productId)!)}>{byId.get(found.productId)!.name}</Link> · {formatKes(currentPrice(byId.get(found.productId)!))}
            </h2>
            <p className="t-small t-muted" style={{ margin: "8px 0 4px" }}>
              {t.pnFits}
            </p>
            <ul className="chips">
              {found.fits.map((m) => (
                <li key={m.slug}>
                  <Link href={href({ model: m.slug })} className="chip chip-sm">
                    {t.showFor(m.name)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="notice notice-warning" style={{ marginTop: 16 }}>
            {t.pnNone(pn)}{" "}
            <a href={whatsappLink(`Hello Deed, do you have part ${pn}?`)} rel="noopener">
              {t.ask}
            </a>
          </p>
        )
      ) : (
        <section style={{ marginTop: 18 }}>
          <p className="t-body2">{t.pick}</p>
          <h2 className="t-h3" style={{ margin: "16px 0 10px" }}>
            {t.popular}
          </h2>
          <ul className="chips">
            {models.map((m) => (
              <li key={m.slug}>
                <Link href={href({ model: m.slug })} className="chip">
                  {m.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="notice notice-info parts-note">
        <Icon name="screwdriver-wrench" />
        <span>
          <strong>{t.notSure}</strong> {t.fitting}{" "}
          <a href={whatsappLink("Hello Deed, I'd like help choosing a part.")} rel="noopener">
            {t.ask}
          </a>
        </span>
      </p>
    </div>
  );
}
