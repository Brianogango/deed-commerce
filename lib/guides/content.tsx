import Link from "next/link";

import { currentPrice, productHref } from "../catalog";
import { formatKes } from "../format";
import { shopRules } from "../shop-rules";
import { BENCH_TEST, GRADE_ROWS } from "../grades";
import { byPrice, type Guide, type GuideCtx, inStock, model, spec } from "./types";

/** Days to return a renewed laptop, as the ERP has them when the page is drawn. */
const RenewedReturnDays = () => <>{shopRules().renewedReturnDays}</>;

/** The first five answer pages (§18.3 operations list): students, business, ThinkPad vs EliteBook, how we test, CCTV cost. */

const renewed = (c: GuideCtx) => inStock(c, "laptops").filter((p) => p.unit).sort(byPrice(c));
const laptops = (c: GuideCtx) => inStock(c, "laptops").sort(byPrice(c));
const price = (c: GuideCtx, p: Parameters<typeof currentPrice>[0]) => formatKes(currentPrice(p, c.now));

function bands(c: GuideCtx) {
  const list = laptops(c);
  const cuts = [30_000, 40_000, 50_000];
  const out: { label: string; count: number; from?: string; example?: string; href?: string }[] = [];
  let lo = 0;
  for (const hi of [...cuts, Infinity]) {
    const inBand = list.filter((p) => currentPrice(p, c.now) >= lo && currentPrice(p, c.now) < hi);
    out.push({
      label: hi === Infinity ? `KES ${lo.toLocaleString("en-KE")} and up` : lo === 0 ? `Under KES ${hi.toLocaleString("en-KE")}` : `KES ${lo.toLocaleString("en-KE")}–${hi.toLocaleString("en-KE")}`,
      count: inBand.length,
      from: inBand[0] ? price(c, inBand[0]) : undefined,
      example: inBand[0] ? (inBand[0].unit ? `${model(inBand[0])} · Grade ${inBand[0].unit.passport.grade}` : inBand[0].name) : undefined,
      href: inBand[0] ? productHref(inBand[0]) : undefined,
    });
    lo = hi;
  }
  return out;
}

const students: Guide = {
  slug: "best-laptop-for-students-kenya",
  title: "Best laptop for students in Kenya",
  question: "What's the best laptop for a student in Kenya?",
  description: "How much to spend, how much memory you need, and the laptops in stock at Deed today, with their test results and prices.",
  topic: "Laptops",
  updated: "2026-11-30",
  answer: (c) => {
    const r = renewed(c);
    const cheapest = r[0];
    return (
      <>
        For most students, a tested renewed business laptop with 8 GB of memory and an SSD is enough for notes, research, video classes and Microsoft Office.
        {cheapest ? (
          <>
            {" "}
            Today the most affordable one at Deed is the <Link href={productHref(cheapest)}>{model(cheapest)}</Link> (Grade {cheapest.unit!.passport.grade}) at {price(c, cheapest)}, and {r.length} renewed laptops are in stock from {price(c, cheapest)} to {price(c, r[r.length - 1]!)}.
          </>
        ) : null}{" "}
        Each shows its own battery health and test results, has a 6-month warranty and can be returned within <RenewedReturnDays /> days.
      </>
    );
  },
  body: (c) => (
    <>
      <h2>How much should I spend?</h2>
      <p>What&apos;s in stock today, by price:</p>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Budget</th>
              <th scope="col">In stock</th>
              <th scope="col">From</th>
            </tr>
          </thead>
          <tbody>
            {bands(c).map((b) => (
              <tr key={b.label}>
                <th scope="row">{b.label}</th>
                <td>{b.count}</td>
                <td>{b.href ? <Link href={b.href}>{`${b.example} · ${b.from}`}</Link> : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>What to look for</h2>
      <ul>
        <li>
          <strong>Memory:</strong> 8 GB is comfortable for documents, browsing and video calls. Choose 16 GB if you&apos;ll run programming tools or design software.
        </li>
        <li>
          <strong>Storage:</strong> an SSD makes the laptop start and open files quickly. 256 GB holds coursework; 512 GB if you keep videos or large projects.
        </li>
        <li>
          <strong>Battery health:</strong> every renewed laptop&apos;s page shows its measured battery health. Grade A means 80% or more, Grade B 70% or more.
        </li>
        <li>
          <strong>Size:</strong> a 14-inch laptop is the easiest to carry to class every day.
        </li>
      </ul>
      <h2>Paying for it</h2>
      <p>
        With <Link href="/lipa-pole-pole">Lipa Pole Pole</Link> you save towards the laptop by M-Pesa and collect it the day it&apos;s paid. There&apos;s no interest and no credit check. If you have an old laptop, a{" "}
        <Link href="/trade-in">trade-in</Link> can take money off.
      </p>
    </>
  ),
  picks: (c) => renewed(c).slice(0, 4),
  picksTitle: "Renewed laptops in stock, lowest price first",
  faqs: (c) => [
    { q: "Is a renewed laptop good enough for university?", a: "Yes, if it has been tested. Every Deed renewed laptop shows its battery health and the result of each check on its own page, carries a 6-month Deed warranty, and can be returned within {renewedDays} days for any reason." },
    { q: "Can I pay for a laptop in instalments?", a: "With Lipa Pole Pole you save towards the laptop by M-Pesa and collect it once it's fully paid. There's no interest and no credit check; Deed doesn't lend money." },
    { q: "Do I need 8 GB or 16 GB of memory?", a: "8 GB is enough for documents, browsing, video classes and Office. Choose 16 GB for programming, design or video editing." },
    ...(renewed(c)[0] ? [{ q: "What's the cheapest laptop Deed has today?", a: `The ${model(renewed(c)[0]!)} (Grade ${renewed(c)[0]!.unit!.passport.grade}) at ${price(c, renewed(c)[0]!)}, excluding VAT.` }] : []),
  ],
  cta: { label: "See all renewed laptops", href: "/renewed" },
};

const business: Guide = {
  slug: "laptops-for-business-kenya",
  title: "Buying laptops for a business in Kenya",
  question: "How can a business in Kenya buy laptops on account?",
  description: "Deed Business: store prices with quotations for larger orders, approvals, LPOs, eTIMS tax invoices and company credit, plus the business laptops in stock today.",
  topic: "Business",
  updated: "2026-11-30",
  answer: (c) => (
    <>
      Register your organisation with Deed Business. Once Deed approves it, your staff raise purchase requests at the store's prices (or on a quotation Deed has discounted for you), the right people approve them, and Deed delivers on company credit with an eTIMS tax invoice in your KRA PIN.
      {laptops(c).length ? ` ${laptops(c).length} laptops are in stock today, from ${price(c, laptops(c)[0]!)}.` : ""}
    </>
  ),
  body: () => (
    <>
      <h2>How it works</h2>
      <ol>
        <li>
          <strong>Register</strong> your organisation with its KRA PIN. Deed reviews it and agrees a credit limit and terms with you.
        </li>
        <li>
          <strong>Request:</strong> staff choose from Deed's price list, the same prices as the store, with a cost centre and delivery address. For a larger order, ask for a quotation and Deed can discount it. They see who will approve and whether it fits your credit before they submit.
        </li>
        <li>
          <strong>Approve:</strong> your approval rules route each request by amount (for example, a department head, then finance). Approvers confirm with an authenticator app.
        </li>
        <li>
          <strong>Order and pay:</strong> the final approval sends the order to Deed on company credit. Attach your LPO number, track delivery, and pay invoices from your statement.
        </li>
      </ol>
      <h2>After you buy</h2>
      <p>Every serial Deed sells you is listed with its warranty. Book one collection for several repairs at once.</p>
    </>
  ),
  picks: (c) => laptops(c).slice(0, 4),
  picksTitle: "Laptops in stock today",
  faqs: () => [
    { q: "Do you issue eTIMS tax invoices with our KRA PIN?", a: "Yes. Business orders get an eTIMS tax invoice in your organisation's name and KRA PIN." },
    { q: "Can we pay against an LPO?", a: "Yes. Attach your LPO number to each order in the business portal; invoices appear on your statement." },
    { q: "What credit terms do you offer?", a: "Deed agrees a credit limit and terms with each organisation when it approves the account. Your available credit is shown before every request is submitted." },
    { q: "Can someone approve their own purchase?", a: "No. Requests go to the approver your rules name, never the person who raised them, and approvers must confirm with an authenticator app." },
  ],
  cta: { label: "Register your organisation", href: "/business" },
};

const thinkpadVsElitebook: Guide = {
  slug: "thinkpad-vs-elitebook",
  title: "ThinkPad vs EliteBook: which renewed laptop?",
  question: "ThinkPad or EliteBook: which renewed laptop should I buy?",
  description: "Lenovo ThinkPad and HP EliteBook units in stock at Deed today, side by side: processor, memory, battery health, grade and price.",
  topic: "Renewed",
  updated: "2026-11-30",
  answer: (c) => {
    const t = renewed(c).filter((p) => /thinkpad/i.test(p.name));
    const e = renewed(c).filter((p) => /elitebook/i.test(p.name));
    return (
      <>
        Both are business laptop lines, Lenovo&apos;s and HP&apos;s, so with renewed laptops the bigger difference is the individual unit: its battery health, memory, grade and price.
        {t.length || e.length ? ` Today Deed has ${t.length} ThinkPad${t.length === 1 ? "" : "s"}${t[0] ? ` from ${price(c, t[0])}` : ""} and ${e.length} EliteBook${e.length === 1 ? "" : "s"}${e[0] ? ` from ${price(c, e[0])}` : ""}.` : ""} Compare the units below.
      </>
    );
  },
  body: (c) => {
    const units = renewed(c).filter((p) => /thinkpad|elitebook/i.test(p.name));
    return (
      <>
        <h2>The units in stock today</h2>
        {units.length ? (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Laptop</th>
                    <th scope="col">Grade</th>
                    <th scope="col">Processor</th>
                    <th scope="col">Memory</th>
                    <th scope="col">Battery</th>
                    <th scope="col">Price</th>
                  </tr>
                </thead>
                <tbody>
                  {units.map((p) => (
                    <tr key={p.id}>
                      <th scope="row">
                        <Link href={productHref(p)}>{model(p)}</Link>
                      </th>
                      <td>{p.unit!.passport.grade}</td>
                      <td>{spec(p, "Processor")}</td>
                      <td>{spec(p, "Memory")}</td>
                      <td>{p.unit!.passport.batteryHealthPct}%</td>
                      <td>{price(c, p)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              <Link href={`/compare?ids=${units.slice(0, 4).map((p) => encodeURIComponent(p.id)).join(",")}`}>Compare {Math.min(4, units.length)} of them side by side ›</Link>
            </p>
          </>
        ) : (
          <p>None in stock right now. New units are tested every week.</p>
        )}
        <h2>How to choose</h2>
        <ul>
          <li>
            <strong>Battery health</strong> matters most if you work away from a socket. It&apos;s measured on every unit.
          </li>
          <li>
            <strong>Memory:</strong> 16 GB keeps many browser tabs and Office files open at once; 8 GB suits lighter use.
          </li>
          <li>
            <strong>Grade:</strong> Grade A has no screen marks and light wear only; Grade B may show scuffs but every key and pixel works. Both carry a 6-month warranty.
          </li>
        </ul>
      </>
    );
  },
  faqs: () => [
    { q: "Is a ThinkPad better than an EliteBook?", a: "Neither is better across the board. Both are business lines; for a renewed laptop, compare the actual unit's battery health, memory, grade and price." },
    { q: "Do renewed ThinkPads and EliteBooks have the same warranty?", a: "Yes. Every Deed renewed laptop has a 6-month Deed warranty and can be returned within {renewedDays} days for any reason." },
    { q: "Can I compare two laptops side by side?", a: "Yes. Choose Compare on up to four product pages, or use the link on this page." },
  ],
  cta: { label: "See all renewed laptops", href: "/renewed" },
};

const howWeTest: Guide = {
  slug: "how-deed-tests-renewed-laptops",
  title: "How Deed tests renewed laptops",
  question: "How does Deed test its renewed laptops?",
  description: "The bench test behind every Deed renewed laptop, what Grade A and Grade B mean, and the unit passport published for each machine.",
  topic: "Renewed",
  updated: "2026-11-30",
  answer: (c) => {
    const r = renewed(c);
    const checks = r[0]?.unit?.passport.checks.length;
    return (
      <>
        Every renewed laptop goes through Deed&apos;s bench test: {BENCH_TEST}. The results are published on that laptop&apos;s own page as its unit passport{checks ? `, ${checks} checks per machine,` : ""} with the technician&apos;s name and the date, and the laptop is graded A or B from what we found.
      </>
    );
  },
  body: (c) => {
    const checks = [...new Set(renewed(c).flatMap((p) => p.unit?.passport.checks.map((x) => x.name) ?? []))];
    return (
      <>
        <h2>What we check</h2>
        {checks.length ? (
          <ul className="check-cloud">
            {checks.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        ) : null}
        <p>Battery health and storage health are measured, not estimated, and shown as percentages.</p>
        <h2>What the grades mean</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <td />
                <th scope="col">Grade A</th>
                <th scope="col">Grade B</th>
              </tr>
            </thead>
            <tbody>
              {GRADE_ROWS.map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  <td>{r.a}</td>
                  <td>{r.b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Grades come only from our own bench test. Terms such as &ldquo;Ref&rdquo;, &ldquo;Refurb&rdquo; or &ldquo;Ex-UK&rdquo; from other sellers are never turned into Deed grades. If a laptop doesn&apos;t meet its grade, return it within <RenewedReturnDays /> days.
        </p>
      </>
    );
  },
  picks: (c) => renewed(c).slice(0, 4),
  picksTitle: "See a unit passport",
  faqs: () => [
    { q: "What do Grade A and Grade B mean?", a: `Grade A: battery health ${GRADE_ROWS[0]!.a}, ${GRADE_ROWS[1]!.a.toLowerCase()}, ${GRADE_ROWS[2]!.a.toLowerCase()}. Grade B: battery health ${GRADE_ROWS[0]!.b}, ${GRADE_ROWS[1]!.b.toLowerCase()}, ${GRADE_ROWS[2]!.b.toLowerCase()}. Both have a 6-month warranty.` },
    { q: "Are the photos of the actual laptop?", a: "Yes, on renewed laptops the photos are of that exact machine, taken after testing, with its serial shown." },
    { q: "What if my laptop doesn't match its grade?", a: "Return it within {renewedDays} days and we'll refund or replace it." },
  ],
  cta: { label: "Read the grade guide", href: "/help/grades" },
};

const cctvCost: Guide = {
  slug: "cctv-installation-cost-nairobi",
  title: "CCTV installation cost in Nairobi",
  question: "How much does CCTV installation cost in Nairobi?",
  description: "Today's prices for CCTV kits at Deed, what changes the installation price, and how to get a quote for your site.",
  topic: "Security",
  updated: "2026-11-30",
  answer: (c) => {
    const kits = inStock(c, "cctv-security").sort(byPrice(c));
    return (
      <>
        {kits[0] ? (
          <>
            The equipment starts at {price(c, kits[0])} for the <Link href={productHref(kits[0])}>{kits[0].name}</Link> at Deed today, excluding VAT.{" "}
          </>
        ) : null}
        Installation is quoted for your site, because it depends on how many cameras you need, how far the cables run and where the recorder goes. Ask for a quote and we&apos;ll price it with you before any work starts.
      </>
    );
  },
  body: (c) => {
    const kits = inStock(c, "cctv-security").sort(byPrice(c));
    return (
      <>
        <h2>Kits in stock today</h2>
        {kits.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Kit</th>
                  <th scope="col">What&apos;s included</th>
                  <th scope="col">Price</th>
                </tr>
              </thead>
              <tbody>
                {kits.map((p) => (
                  <tr key={p.id}>
                    <th scope="row">
                      <Link href={productHref(p)}>{p.name}</Link>
                    </th>
                    <td>{p.keySpecs.join(" · ") || "—"}</td>
                    <td>{price(c, p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No kits in stock right now; ask us for a quote and we&apos;ll source one.</p>
        )}
        <h2>What changes the installation price</h2>
        <ul>
          <li>The number of cameras and whether they&apos;re indoors or outdoors.</li>
          <li>How far cables run, and whether they go through walls or ceilings.</li>
          <li>Where the recorder and screen go, and how long you need to keep footage.</li>
          <li>Whether you want to watch the cameras on your phone.</li>
        </ul>
      </>
    );
  },
  faqs: () => [
    { q: "What affects the cost of CCTV installation?", a: "The number of cameras, indoor or outdoor mounting, cable length and routing, where the recorder goes, how long footage is kept, and phone viewing. Deed quotes each site before any work starts." },
    { q: "Can I buy a kit and install it myself?", a: "Yes. Kits are sold with their manufacturer warranty, and Deed handles warranty claims for you." },
    { q: "Do you install CCTV for businesses with several sites?", a: "Yes. Tell us how many sites and cameras in the quote request and we'll plan it with you." },
  ],
  cta: { label: "Ask for a CCTV quote", href: "/services/cctv-installation#quote" },
};

export const GUIDES: Guide[] = [students, business, thinkpadVsElitebook, howWeTest, cctvCost];
export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);
