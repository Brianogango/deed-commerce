import { withRules } from "@/lib/shop-rules";
import type { Metadata } from "next";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { HelpNav } from "@/components/HelpNav";
import { gradeGuide } from "@/lib/store-content";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";

const T = {
  en: {
    title: "What our grades mean",
    description: "How Deed grades renewed laptops: battery health, screen, casing and keyboard for Grade A and Grade B, and the 6-month warranty on every grade.",
    help: "Help",
    crumb: "Renewed grades",
    eyebrow: "Help · Renewed grades",
    grade: "Grade",
    checked: "Every unit is checked against these at quality assurance before release. If yours doesn't meet its grade, return it within {renewedDays} days.",
    how: "How we test",
    howText:
      "Each renewed laptop goes through our bench test: battery and storage health, every port, key and hinge, the screen, camera, speakers and microphone, and a clean, licensed install. The results are published on the laptop's own page as its unit passport, with the technician's name and the date.",
    only: "Grades come only from our own bench test. Terms such as “Ref”, “Refurb” or “Ex-UK” from other sellers are never turned into Deed grades.",
  },
  sw: {
    title: "Maana ya madaraja yetu",
    description: "Jinsi Deed inavyopanga madaraja ya laptop zilizopimwa upya: afya ya betri, skrini, kasha na kibodi kwa Daraja A na Daraja B, na dhamana ya miezi 6 kwa kila daraja.",
    help: "Msaada",
    crumb: "Madaraja",
    eyebrow: "Msaada · Madaraja",
    grade: "Daraja",
    checked: "Kila kifaa hukaguliwa dhidi ya vigezo hivi kabla ya kuuzwa. Ikiwa chako hakifikii daraja lake, kirudishe ndani ya siku {renewedDays}.",
    how: "Jinsi tunavyopima",
    howText:
      "Kila laptop iliyopimwa upya hupitia majaribio yetu ya benchi: afya ya betri na hifadhi, kila port, kitufe na bawaba, skrini, kamera, spika na maikrofoni, na usakinishaji safi wenye leseni. Matokeo yanachapishwa kwenye ukurasa wa laptop hiyo kama pasipoti ya kifaa, pamoja na jina la fundi na tarehe.",
    only: "Madaraja yanatoka kwenye majaribio yetu wenyewe tu. Maneno kama “Ref”, “Refurb” au “Ex-UK” kutoka kwa wauzaji wengine hayageuzwi kamwe kuwa madaraja ya Deed.",
  },
};

export async function generateMetadata({ params }: PageProps<"/[lang]/help/grades">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, description: T[lang].description, ...pageMeta(lang, "/help/grades") };
}

export default async function GradesPage({ params }: PageProps<"/[lang]/help/grades">) {
  const { lang } = await pageLang(params);
  const t = withRules(T[lang]);
  // The ERP's grade guide (E-commerce › Content) when set, else the built-in A and B; Grade C once Deed publishes it.
  const { rows: ROWS, showC } = await gradeGuide(lang);
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: t.help, href: "/help" }, { name: t.crumb, href: "/help/grades" }]} />
      <div className="help-layout">
        <HelpNav current="/help/grades" />
        <div className="prose" style={{ maxWidth: 820 }}>
          <p className="eyebrow">{t.eyebrow}</p>
          <h1 className="t-h1" style={{ margin: "8px 0 20px" }}>
            {t.title}
          </h1>
          <div className="table-wrap" tabIndex={0}>
            <table className="table">
              <thead>
                <tr>
                  <td />
                  <th scope="col">
                    <span className="badge badge-grade-a">{t.grade} A</span>
                  </th>
                  <th scope="col">
                    <span className="badge badge-grade">{t.grade} B</span>
                  </th>
                  {showC ? (
                    <th scope="col">
                      <span className="badge badge-grade">{t.grade} C</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {ROWS.map((r) => (
                  <tr key={r.label}>
                    <th scope="row">{r.label}</th>
                    <td>
                      <strong>{r.a}</strong>
                    </td>
                    <td>
                      <strong>{r.b}</strong>
                    </td>
                    {showC ? (
                      <td>
                        <strong>{"c" in r ? r.c : ""}</strong>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="t-small t-muted" style={{ marginTop: 14 }}>
            {t.checked}
          </p>
          <h2>{t.how}</h2>
          <p>{t.howText}</p>
          <p>{t.only}</p>
        </div>
      </div>
    </div>
  );
}
