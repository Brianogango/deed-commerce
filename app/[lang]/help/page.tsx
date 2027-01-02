import type { Metadata } from "next";
import Link from "@/components/StoreLink";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { HelpNav } from "@/components/HelpNav";
import { Icon } from "@/components/Icon";
import { getLocations } from "@/lib/erp/client";
import type { Location } from "@/lib/erp/types";
import { pageMeta } from "@/lib/i18n";
import { HELP } from "@/lib/i18n/help";
import { withRules } from "@/lib/shop-rules";
import { pageLang } from "@/lib/i18n/request";
import { site, whatsappLink } from "@/lib/site";

export const revalidate = 3600;

export async function generateMetadata({ params }: PageProps<"/[lang]/help">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: HELP[lang].title, description: HELP[lang].description, ...pageMeta(lang, "/help") };
}

async function loadLocations(): Promise<Location[]> {
  try {
    return await getLocations();
  } catch {
    return [];
  }
}

function Table({ cols, rows }: { cols: readonly string[]; rows: readonly (readonly string[])[] }) {
  return (
    <div className="table-wrap" tabIndex={0} style={{ marginTop: 14 }}>
      <table className="table">
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]}>
              <th scope="row">{r[0]}</th>
              {r.slice(1).map((c, i) => (
                <td key={i}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Help centre (A1.19). Return terms are the decided launch policy (§8);
 * a lawyer checks them against the Consumer Protection Act before launch.
 */
export default async function HelpPage({ params }: PageProps<"/[lang]/help">) {
  const { lang } = await pageLang(params);
  const t = withRules(HELP[lang]);
  const locations = await loadLocations();
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: t.crumb, href: "/help" }]} />
      <div className="help-layout">
        <HelpNav />
        <div className="prose" style={{ maxWidth: 820 }}>
          <p className="eyebrow">{t.title}</p>
          <h1 className="t-h1" style={{ margin: "8px 0 24px" }}>
            {t.heading}
          </h1>

          <h2 id="warranty">{t.warranty}</h2>
          <p>{t.warrantyIntro}</p>
          <Table cols={t.warrantyCols} rows={t.warrantyRows} />
          <p style={{ marginTop: 14 }}>
            {t.warrantyNote} <Link href="/warranty">{t.warrantyCheckLink} ›</Link>
          </p>

          <h2 id="returns">{t.returns}</h2>
          <Table cols={t.returnsCols} rows={t.returnsRows} />
          <p style={{ marginTop: 14 }}>{t.refundsNote}</p>

          <h2 id="collection">{t.collection}</h2>
          <p>{t.collectionIntro}</p>
          {locations.length ? (
            <ul className="location-list">
              {locations.map((l) => (
                <li key={l.id} className="card">
                  <Icon name={l.kind === "shop" ? "store" : "location-dot"} />
                  <div>
                    <strong>{l.name}</strong>
                    <p className="t-small">{l.address}</p>
                    <p className="t-small t-muted">{l.hours.map((h) => `${h.days} ${h.hours}`).join(" · ")}</p>
                    <a className="t-small" href={`https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lng}`} rel="noopener">
                      {t.openMaps}
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}

          <h2 id="memory-and-storage">{t.memory}</h2>
          <Table cols={t.memoryCols} rows={t.memoryRows} />
          <p style={{ marginTop: 14 }}>{t.memoryNote}</p>

          <h2 id="paying">{t.paying}</h2>
          <p>{t.payingText}</p>

          <h2 id="contact">{t.contact}</h2>
          <p>
            {t.contactCall} <a href={whatsappLink("Hello Deed")}>{site.phoneDisplay}</a>, {t.contactEmail} <a href={`mailto:${site.email}`}>{site.email}</a>. {t.contactQuote}{" "}
            <Link href="/services#quote">{t.contactForm}</Link>.
          </p>
        </div>
      </div>
    </div>
  );
}
