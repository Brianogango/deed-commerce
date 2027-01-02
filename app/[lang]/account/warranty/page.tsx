import type { Metadata } from "next";

import { AccountHeader } from "@/components/AccountTabs";
import { EmptyState } from "@/components/EmptyState";
import { WarrantyChip } from "@/components/WarrantyChip";
import { accountScope, ownedItems } from "@/lib/account";
import { formatLongDate } from "@/lib/format";
import { translateMessage } from "@/lib/i18n/messages";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { isMockMode } from "@/lib/erp/client";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Warranty",
    cols: { device: "Device", cover: "Cover", ends: "Ends", status: "Status", actions: "Actions" },
    startsOnCollection: "starts on collection",
    certificate: "Certificate ↗",
    certNotReady: "That certificate isn't ready yet. It's issued when the device is handed over to you; if you've already collected it, give it a few minutes or ask us on WhatsApp.",
    empty: "Devices you buy from Deed show their warranty here, from the day you collect them.",
    wrong: "Something wrong?",
    wrongText: "Warranty claims are booked as a repair; we check cover when the device arrives. Deed handles claims with every manufacturer for you.",
    claim: "Make a claim ↗",
    doa: "Dead on arrival?",
    doaText: "If a new item doesn't work within {newDays} days, bring it back and we swap it from stock at once, no repair wait.",
  },
  sw: {
    title: "Dhamana",
    cols: { device: "Kifaa", cover: "Dhamana", ends: "Inaisha", status: "Hali", actions: "Vitendo" },
    startsOnCollection: "inaanza ukichukua",
    certificate: "Cheti ↗",
    certNotReady: "Cheti hicho bado hakiko tayari. Hutolewa kifaa kinapokabidhiwa kwako; ikiwa tayari umekichukua, subiri dakika chache au tuulize kwa WhatsApp.",
    empty: "Vifaa unavyonunua kutoka Deed vinaonyesha dhamana yake hapa, kuanzia siku unapovichukua.",
    wrong: "Kuna tatizo?",
    wrongText: "Madai ya dhamana yanawekwa kama matengenezo; tunakagua dhamana kifaa kikifika. Deed inashughulikia madai na kila mtengenezaji kwa niaba yako.",
    claim: "Weka dai ↗",
    doa: "Imefika haifanyi kazi?",
    doaText: "Bidhaa mpya isipofanya kazi ndani ya siku {newDays}, ilete tutakubadilishia papo hapo kutoka stoo, bila kusubiri matengenezo.",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/warranty">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/**
 * Warranty centre (A3.5). Cover and dates come from the ERP e-warranty; the
 * certificate and live check open the ERP warranty page already identified.
 */
export default async function WarrantyPage({ params, searchParams }: PageProps<"/[lang]/account/warranty">) {
  const { lang } = await pageLang(params);
  const certNotReady = (await searchParams).certificate === "unavailable";
  const t = T[lang];
  const { session, orderWhere } = await accountScope("/account/warranty");
  const owned = (await ownedItems(orderWhere)).filter((o) => o.item.warrantyMonths > 0);
  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/warranty" />
      <h2 className="t-h2" style={{ marginBottom: 16 }}>
        {t.title}
      </h2>
      {certNotReady ? <p className="notice" role="status" style={{ marginBottom: 16 }}>{t.certNotReady}</p> : null}
      {owned.length ? (
        <div className="table-wrap" tabIndex={0}>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">{t.cols.device}</th>
                <th scope="col">{t.cols.cover}</th>
                <th scope="col">{t.cols.ends}</th>
                <th scope="col">{t.cols.status}</th>
                <th scope="col">
                  <span className="visually-hidden">{t.cols.actions}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {owned.map((o) => {
                // The certificate and live check are the ERP's e-warranty page, opened signed in (A3.5).
                // The ERP issues an e-warranty per serial-numbered unit, so only those have a certificate to open.
                const cert = isMockMode() || !o.item.erpUnitId ? null : `/api/portal?to=warranty&ref=${encodeURIComponent(o.item.erpUnitId)}`;
                return (
                  <tr key={o.item.id}>
                    <th scope="row" style={{ color: "var(--ink)", fontWeight: 700 }}>
                      {o.item.name.split(" · ")[0]}
                      {o.item.serialMasked ? <span className="t-small t-muted" style={{ display: "block", fontWeight: 400 }}>S/N {o.item.serialMasked}</span> : null}
                    </th>
                    <td>{translateMessage(o.warranty.cover, lang)}</td>
                    <td>{o.warranty.endsAt ? formatLongDate(o.warranty.endsAt, lang) : t.startsOnCollection}</td>
                    <td>
                      <WarrantyChip w={o.warranty} />
                    </td>
                    <td>{cert && o.warranty.status !== "pending" ? <a href={cert}>{t.certificate}</a> : null}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState icon="shield-halved">{t.empty}</EmptyState>
      )}
      <div className="account-lists" style={{ marginTop: 16 }}>
        <div className="card account-list">
          <h3 className="t-h3">{t.wrong}</h3>
          <p className="t-small t-body2" style={{ margin: "6px 0 14px" }}>
            {t.wrongText}
          </p>
          <a className="btn btn-outline" href="/api/portal?to=repair_new&back=/account/warranty">
            {t.claim}
          </a>
        </div>
        <div className="card account-list">
          <h3 className="t-h3">{t.doa}</h3>
          <p className="t-small t-body2" style={{ margin: "6px 0 0" }}>
            {t.doaText}
          </p>
        </div>
      </div>
    </div>
  );
}
