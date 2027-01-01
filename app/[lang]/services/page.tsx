import type { Metadata } from "next";
import Link from "next/link";

import { submitLead } from "@/app/actions";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { JsonLd } from "@/components/JsonLd";
import { QuoteForm } from "@/components/QuoteForm";
import { SERVICE_PAGES } from "@/lib/services";
import { serviceTypes } from "@/lib/leads/validate";
import { whatsappLink } from "@/lib/site";
import { serviceLd } from "@/lib/structured-data";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

const ICONS = { support: "headset", cctv: "video", network: "network-wired", devices: "laptop", repairs: "screwdriver-wrench", software: "compact-disc", disposal: "recycle" } as const;

const T = texts({
  en: {
    title: "IT services for offices in Nairobi",
    description: "Outsourced IT support, CCTV and network installation, and device setup for offices in Nairobi. Ask Deed for a quote.",
    crumb: "IT services",
    h1: "Your office IT, looked after.",
    sub: "Deed supports offices across Nairobi: the people who sell you the laptops also set them up, connect them and keep them running.",
    services: {
      support: ["IT support contracts", "A named team for your office: help desk, updates, backups and on-site visits, on a monthly agreement."],
      cctv: ["CCTV installation", "Cameras, recorders and remote viewing on your phone, supplied and installed, with a site survey first."],
      network: ["Networks and Wi-Fi", "Structured cabling, switches and Wi-Fi that reaches every desk, set up and documented."],
      devices: ["Device setup", "New laptops imaged, set up and delivered ready to use, with accounts, email and security in place."],
      repairs: ["Repairs for offices", "Collection, workshop repair and return for a whole fleet, tracked in one place."],
      software: ["Licensed software", "Microsoft 365, Office and Windows licences, bought and installed properly."],
      disposal: ["IT equipment disposal", "Old laptops, desktops and printers collected, wiped, and bought back, reused or recycled."],
    },
    quote: "Request a quote",
    tell: "Tell us what you need.",
    back: "We'll get back to you with questions or a quote. Your request goes straight to our sales team.",
    send: "Send request",
  },
  sw: {
    title: "Huduma za IT kwa ofisi Nairobi",
    description: "Huduma za IT kwa mkataba, kufunga CCTV na mitandao, na kuandaa vifaa kwa ofisi za Nairobi. Omba bei kutoka Deed.",
    crumb: "Huduma za IT",
    h1: "IT ya ofisi yako, inashughulikiwa.",
    sub: "Deed inahudumia ofisi kote Nairobi: watu wanaokuuzia laptop pia wanaziandaa, kuziunganisha na kuzifanya ziendelee kufanya kazi.",
    services: {
      support: ["Mikataba ya huduma za IT", "Timu maalum kwa ofisi yako: dawati la msaada, masasisho, nakala rudufu na kutembelea ofisi, kwa mkataba wa kila mwezi."],
      cctv: ["Kufunga CCTV", "Kamera, vifaa vya kurekodi na kutazama kwenye simu yako, vinaletwa na kufungwa, baada ya ukaguzi wa eneo kwanza."],
      network: ["Mitandao na Wi-Fi", "Nyaya zilizopangwa, swichi na Wi-Fi inayofika kila meza, vinawekwa na kuandikwa."],
      devices: ["Kuandaa vifaa", "Laptop mpya zinawekwa programu, kuandaliwa na kuletwa tayari kutumika, pamoja na akaunti, barua pepe na usalama."],
      repairs: ["Matengenezo kwa ofisi", "Kuchukua, kutengeneza karakana na kurudisha kwa vifaa vyote, vikifuatiliwa sehemu moja."],
      software: ["Programu zenye leseni", "Leseni za Microsoft 365, Office na Windows, zinanunuliwa na kusakinishwa ipasavyo."],
      disposal: ["Kuondoa vifaa vya zamani vya IT", "Laptop, kompyuta na printa za zamani zinachukuliwa, zinafutwa data, kisha zinanunuliwa, kutumiwa tena au kurejelezwa."],
    },
    quote: "Omba bei",
    tell: "Tuambie unachohitaji.",
    back: "Tutakujibu kwa maswali au bei. Ombi lako linaenda moja kwa moja kwa timu yetu ya mauzo.",
    send: "Tuma ombi",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/services">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, description: T[lang].description, ...pageMeta(lang, "/services") };
}

export default async function ServicesPage({ params }: PageProps<"/[lang]/services">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const SERVICES = (Object.keys(ICONS) as (keyof typeof ICONS)[]).map((id) => ({ id, icon: ICONS[id], name: t.services[id][0] ?? "", text: t.services[id][1] ?? "" }));
  const action = submitLead.bind(null, "it_service", "/services");
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: t.crumb, href: "/services" }]} />
      <header className="page-hero">
        <p className="eyebrow">{t.crumb}</p>
        <h1 className="t-display">{t.h1}</h1>
        <p className="hero-sub" style={{ maxWidth: 620 }}>
          {t.sub}
        </p>
      </header>

      <ul className="service-grid">
        {SERVICES.map((s) => (
          <li key={s.id} id={s.id} className="card">
            <span className="dept-circle">
              <Icon name={s.icon} />
            </span>
            <h2 className="t-h3">{s.name}</h2>
            <p className="t-body2">{s.text}</p>
            {/* The service's own page is in English only for now. */}
            {lang === "en" ? (
              <Link href={`/services/${SERVICE_PAGES.find((x) => x.id === s.id)!.slug}`} className="text-link service-more">
                {s.name}: how it works ›
              </Link>
            ) : null}
          </li>
        ))}
      </ul>

      <section className="section quote-section" id="quote" aria-labelledby="quote-title">
        <div>
          <p className="eyebrow">{t.quote}</p>
          <h2 className="t-h2" id="quote-title" style={{ margin: "8px 0 12px" }}>
            {t.tell}
          </h2>
          <p className="t-body2">{t.back}</p>
        </div>
        <div className="card" style={{ padding: 28 }}>
          <QuoteForm
            action={action}
            serviceTypes={serviceTypes("it_service")}
            submitLabel={t.send}
            whatsappHref={whatsappLink("Hello Deed, I'd like a quote for IT services.")}
            icons={{ check: <Icon name="check" />, alert: <Icon name="exclamation" /> }}
          />
        </div>
      </section>

      <JsonLd data={SERVICES.map((s) => serviceLd(s.name, s.text, `${lang === "sw" ? "/sw" : ""}/services#${s.id}`))} />
    </div>
  );
}
