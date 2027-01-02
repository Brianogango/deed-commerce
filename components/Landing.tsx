import { withRules } from "@/lib/shop-rules";
import Link from "@/components/StoreLink";

import { formatKes } from "@/lib/format";
import type { HomePhoto as Photo } from "@/lib/home-photos";
import type { ModelRow } from "@/lib/landing";
import { faqLd } from "@/lib/structured-data";

import { Breadcrumbs } from "./Breadcrumbs";
import { HomePhoto } from "./HomePhoto";
import { Icon, type IconName } from "./Icon";
import { JsonLd } from "./JsonLd";

/** The head of a landing page: what it is, the answer in one line, and what Deed stands behind. */
export function LandingHero({ crumb, path, parent, eyebrow, title, sub, photo, proof, cta, second }: {
  crumb: string;
  path: string;
  /** The page this one sits under, in the breadcrumb. */
  parent?: { name: string; href: string };
  eyebrow: string;
  title: string;
  sub: string;
  photo: Photo;
  proof: [IconName, string][];
  cta: { href: string; label: string };
  second?: { href: string; label: string };
}) {
  return (
    <>
      <Breadcrumbs items={[...(parent ? [parent] : []), { name: crumb, href: path }]} />
      <section className="lp-hero lp-hero--short" aria-labelledby="landing-title">
        <HomePhoto photo={photo} sizes="(max-width: 1240px) 100vw, 1240px" className="lp-hero-photo" priority />
        <div className="lp-hero-copy">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="lp-hero-title" id="landing-title">
            {title}
          </h1>
          <p className="lp-hero-sub">{sub}</p>
          <div className="lp-hero-actions">
            <a href={cta.href} className="btn btn-light btn-lg">
              {cta.label} <Icon name="arrow-right" />
            </a>
            {second ? (
              <Link href={second.href} className="lp-hero-link">
                {second.label}
              </Link>
            ) : null}
          </div>
        </div>
        <ul className="lp-proof">
          {withRules(proof).map(([icon, text]) => (
            <li key={text}>
              <Icon name={icon} />
              {text}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

export const RENEWED_PROOF: [IconName, string][] = [
  ["check", "Tested on our own bench"],
  ["shield-halved", "6-month Deed warranty"],
  ["recycle", "{renewedDays} days to return it"],
  ["wallet", "Pay by M-Pesa"],
];

/** The models side by side, from today's stock. */
export function ModelTable({ rows, title }: { rows: ModelRow[]; title: string }) {
  // One row compares nothing: its card already says it all.
  if (rows.length < 2) return null;
  return (
    <section className="section" aria-labelledby="compare-title">
      <h2 className="t-h2" id="compare-title" style={{ marginBottom: 16 }}>
        {title}
      </h2>
      <div className="table-wrap" tabIndex={0}>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col">Processor</th>
              <th scope="col">Memory</th>
              <th scope="col">Storage</th>
              <th scope="col">Grade</th>
              <th scope="col">Battery</th>
              <th scope="col">In stock</th>
              <th scope="col">Price</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.href}>
                <th scope="row">
                  <Link href={r.href}>{r.name}</Link>
                  {r.noKeyboard ? " (keyboard not included)" : ""}
                </th>
                <td>{r.processor}</td>
                <td>{r.memory}</td>
                <td>{r.storage}</td>
                <td>{r.grades}</td>
                <td>{r.battery}</td>
                <td>{r.units}</td>
                <td>{r.from === r.to ? formatKes(r.from) : `From ${formatKes(r.from)}`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="t-small t-muted" style={{ marginTop: 10 }}>
        Today&apos;s stock and prices, excluding VAT. Battery is the health we measured on each laptop.
      </p>
    </section>
  );
}

export interface LandingFaq {
  q: string;
  a: string;
  href?: string;
}

export function LandingFaqs({ faqs }: { faqs: LandingFaq[] }) {
  return (
    <section className="section guide prose" aria-labelledby="landing-faq">
      <h2 id="landing-faq">Questions people ask</h2>
      {faqs.map((f) => (
        <details key={f.q} className="faq">
          <summary>{f.q}</summary>
          <p>
            {f.a}
            {f.href ? (
              <>
                {" "}
                <Link href={f.href}>More about this</Link>
              </>
            ) : null}
          </p>
        </details>
      ))}
      <JsonLd data={faqLd(faqs)} />
    </section>
  );
}

/** Links between the landing pages and the pages they lead to. */
export function LandingMore({ current }: { current: string }) {
  const links = [
    ["/renewed", "All refurbished laptops"],
    ["/laptops-under-20000", "Laptops under KES 20,000"],
    ["/laptops-under-30000", "Laptops under KES 30,000"],
    ["/student-laptops", "Student laptops"],
    ["/bulk-laptops", "Laptops for schools and offices"],
    ["/computer-shop-nairobi", "Visit our Nairobi shop"],
  ].filter(([href]) => href !== current);
  return (
    <nav className="section landing-more" aria-label="Related pages">
      <h2 className="t-h3">Keep looking</h2>
      <ul>
        {links.map(([href, label]) => (
          <li key={href}>
            <Link href={href!} className="landing-chip">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
