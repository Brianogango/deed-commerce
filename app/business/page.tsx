import type { Metadata } from "next";

import { submitLead } from "@/app/actions";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { QuoteForm } from "@/components/QuoteForm";
import { Icon } from "@/components/Icon";
import { serviceTypes } from "@/lib/leads/validate";
import { whatsappLink } from "@/lib/site";

export const metadata: Metadata = {
  title: "Deed for business",
  description: "IT procurement for organisations in Nairobi: quotes, matched batches of tested laptops, KRA eTIMS tax invoices, and one place for warranty and repairs.",
  alternates: { canonical: "/business" },
};

const FEATURES = [
  { title: "Quotes", text: "Tell us what the team needs; our business desk answers with a quote" },
  { title: "Matched batches", text: "The same model and grade for every desk, tested and set up" },
  { title: "Tax invoices", text: "Issued through KRA eTIMS with your company KRA PIN" },
  { title: "One warranty desk", text: "Deed handles claims with every brand, tracked by serial" },
];

/**
 * Business landing (A1.14). Phase 1: a quote request into the ERP CRM, in the
 * page's final layout. Online registration (legal name, KRA PIN, phone code),
 * approvers and company credit arrive with the business portal in Phase 3.
 */
export default function BusinessPage() {
  const action = submitLead.bind(null, "business", "/business");
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: "Business", href: "/business" }]} />
      <section className="split-hero">
        <div className="split-copy">
          <p className="eyebrow">Deed business</p>
          <h1 className="t-display">IT procurement without the chasing.</h1>
          <p className="hero-sub">
            Quotes from one business desk, KRA eTIMS invoices, credit terms after your third paid order, and every device tracked by serial.
          </p>
          <ul className="feature-cards">
            {FEATURES.map((f) => (
              <li key={f.title} className="card">
                <strong>{f.title}</strong>
                <span className="t-small t-muted">{f.text}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="card form-card" id="quote">
          <h2 className="t-h3">Get a business quote</h2>
          <p className="t-small t-muted" style={{ margin: "4px 0 18px" }}>
            First orders are paid upfront; company credit becomes available after the third paid order.
          </p>
          <QuoteForm
            action={action}
            business
            serviceTypes={serviceTypes("business")}
            submitLabel="Get a quote"
            whatsappHref={whatsappLink("Hello Deed, I'd like a business quote.")}
            icons={{ check: <Icon name="check" />, alert: <Icon name="exclamation" /> }}
          />
        </div>
      </section>
    </div>
  );
}
