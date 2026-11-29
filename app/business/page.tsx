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
  { title: "Approvals", text: "Thresholds, cost centres, delegation, and a second factor for every approver" },
  { title: "Quotes and LPOs", text: "Request quotes, accept them online, attach LPOs" },
  { title: "Credit and statements", text: "Limits, open invoices, statements to pay by bank or M-Pesa" },
  { title: "Asset registry", text: "Devices by serial, warranty status, bulk repairs" },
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
            Contract prices, approvals your auditors will like, LPOs, credit terms after your third paid order, and every device tracked by serial.
          </p>
          <div className="action-row">
            <a href="/b/register" className="btn btn-secondary btn-lg">
              Register your organisation
            </a>
            <a href="/b/sign-in" className="text-link">
              Sign in to Deed Business ›
            </a>
          </div>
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
          <h2 className="t-h3">Prefer to talk first? Get a quote</h2>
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
