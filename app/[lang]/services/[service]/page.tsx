import type { Metadata } from "next";
import Link from "@/components/StoreLink";
import { notFound } from "next/navigation";

import { submitLead } from "@/app/actions";
import { Icon } from "@/components/Icon";
import { JsonLd } from "@/components/JsonLd";
import { LandingFaqs, LandingHero } from "@/components/Landing";
import { ProductGrid } from "@/components/ProductCard";
import { QuoteForm } from "@/components/QuoteForm";
import { availability, oneCardPerModel } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import type { Product } from "@/lib/erp/types";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { serviceTypes } from "@/lib/leads/validate";
import { SERVICE_PAGES, servicePage } from "@/lib/services";
import { whatsappLink } from "@/lib/site";
import { isStandin } from "@/lib/standin";
import { serviceLd } from "@/lib/structured-data";

export const revalidate = 60;

export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<"/[lang]/services/[service]">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  const s = servicePage((await params).service);
  if (!s) return {};
  return { title: s.metaTitle, description: s.description, ...pageMeta(lang, `/services/${s.slug}`) };
}

/** A few things Deed supplies for the job: one of each kind, what's in stock and has its own photo first. */
function equipment(products: Product[], department: string, now: number): Product[] {
  const rank = (p: Product) => (availability(p).collectToday ? 0 : 2) + (p.images.some((i) => !isStandin(i)) ? 0 : 1);
  const list = oneCardPerModel(products.filter((p) => p.departmentSlug === department && availability(p).orderable), now).sort((a, b) => rank(a) - rank(b));
  const kinds = new Set<string>();
  const first = list.filter((p) => !kinds.has(p.categorySlug) && kinds.add(p.categorySlug));
  return [...first, ...list.filter((p) => !first.includes(p))].slice(0, 5);
}

/** One IT service: what it covers, how it goes, advice worth reading, and a quotation form with the service chosen. */
export default async function ServicePageView({ params }: PageProps<"/[lang]/services/[service]">) {
  const s = servicePage((await params).service);
  if (!s) notFound();
  const now = Date.now();
  const picks = s.department ? equipment(await getProducts().catch(() => []), s.department.slug, now) : [];
  const path = `/services/${s.slug}`;
  return (
    <div className="container">
      <LandingHero crumb={s.name} path={path} parent={{ name: "IT services", href: "/services" }} eyebrow={s.name} title={s.h1} sub={s.sub} photo={s.photo} proof={s.proof} cta={{ href: "#quote", label: s.form.cta }} second={s.second} />

      <section className="section" aria-labelledby="cover-title">
        <h2 className="t-h2" id="cover-title" style={{ marginBottom: 20 }}>
          {s.coverTitle}
        </h2>
        <ul className="service-cover">
          {s.cover.map(([title, text]) => (
            <li key={title}>
              <Icon name="check" />
              <span>
                <strong>{title}</strong>
                {text}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="section" aria-labelledby="steps-title">
        <h2 className="t-h2" id="steps-title" style={{ marginBottom: 20 }}>
          How it works
        </h2>
        <ol className="lp-steps lp-steps--four">
          {s.steps.map(([title, text], i) => (
            <li key={title}>
              <span className="lp-step-n" aria-hidden="true">
                {i + 1}
              </span>
              <strong>{title}</strong>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="section guide prose" aria-labelledby="advice">
        <h2 id="advice">{s.adviceTitle}</h2>
        <ul>
          {s.advice.map(([title, text]) => (
            <li key={title}>
              <strong>{title}{/[?]$/.test(title) ? "" : "."}</strong> {text}
            </li>
          ))}
        </ul>
      </section>

      {picks.length >= 3 && s.department ? (
        <section className="section" aria-labelledby="equipment-title">
          <h2 className="t-h2" id="equipment-title" style={{ marginBottom: 16 }}>
            {s.department.title}
          </h2>
          <ProductGrid products={picks} now={now} />
        </section>
      ) : null}

      <section className="section quote-section" id="quote" aria-labelledby="quote-title">
        <div>
          <p className="eyebrow">{s.name}</p>
          <h2 className="t-h2" id="quote-title" style={{ margin: "8px 0 12px" }}>
            {s.form.cta}
          </h2>
          <p className="t-body2">Your request goes straight to our sales team, who reply with questions or a quotation.</p>
          {s.visitNote ? (
            <p className="t-body2" style={{ marginTop: 12 }}>
              <strong>{s.visitNote}</strong>
            </p>
          ) : null}
        </div>
        <div className="card" style={{ padding: 28 }}>
          <QuoteForm
            action={submitLead.bind(null, s.form.kind, path)}
            serviceTypes={serviceTypes(s.form.kind)}
            business={s.form.kind === "business"}
            choice={s.form.choice}
            placeholder={s.form.placeholder}
            submitLabel="Send request"
            whatsappHref={whatsappLink(`Hello Deed, I'd like a quotation: ${s.name}.`)}
            icons={{ check: <Icon name="check" />, alert: <Icon name="exclamation" /> }}
          />
        </div>
      </section>

      <LandingFaqs faqs={s.faqs} />

      <nav className="section landing-more" aria-label="Other services">
        <h2 className="t-h3">Our other services</h2>
        <ul>
          {SERVICE_PAGES.filter((x) => x.slug !== s.slug).map((x) => (
            <li key={x.slug}>
              <Link href={`/services/${x.slug}`} className="landing-chip">
                {x.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <JsonLd data={serviceLd(s.name, s.description, path)} />
    </div>
  );
}
