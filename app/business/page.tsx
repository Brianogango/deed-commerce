import type { Metadata } from "next";

import { submitLead } from "@/app/actions";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { QuoteForm } from "@/components/QuoteForm";
import { serviceTypes } from "@/lib/leads/validate";
import { whatsappLink } from "@/lib/site";

export const metadata: Metadata = {
  title: "Deed for business",
  description: "Tested laptops and office IT for organisations in Nairobi: matched batches, eTIMS tax invoices, and one place for warranty and repairs.",
  alternates: { canonical: "/business" },
};

/**
 * Business landing (A1.14), Phase 1: a quote request into the ERP CRM.
 * Online registration, approvers and company credit arrive with the business
 * portal in Phase 3.
 */
export default function BusinessPage() {
  const action = submitLead.bind(null, "business", "/business");
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: "Business", href: "/business" }]} />
      <header className="page-hero">
        <p className="eyebrow">Deed for business</p>
        <h1 className="t-display">Equip the whole team.</h1>
        <p className="hero-sub" style={{ maxWidth: 620 }}>
          Matched batches of tested or new laptops, printers and networking, with a KRA eTIMS tax invoice and one place to go for warranty and repairs.
        </p>
      </header>

      <ul className="trust-row" style={{ marginTop: 32 }}>
        <li>
          <Icon name="laptop" />
          <span>
            <strong>Matched batches</strong> The same model and grade for every desk
          </span>
        </li>
        <li>
          <Icon name="shield-halved" />
          <span>
            <strong>One warranty desk</strong> Deed handles claims with every brand
          </span>
        </li>
        <li>
          <Icon name="building" />
          <span>
            <strong>Tax invoices</strong> Issued through KRA eTIMS, with your KRA PIN
          </span>
        </li>
        <li>
          <Icon name="truck-fast" />
          <span>
            <strong>Delivered and set up</strong> Ready to use on day one
          </span>
        </li>
      </ul>

      <section className="section quote-section" id="quote" aria-labelledby="quote-title">
        <div>
          <p className="eyebrow">Business quote</p>
          <h2 className="t-h2" id="quote-title" style={{ margin: "8px 0 12px" }}>
            What does your team need?
          </h2>
          <p className="t-body2">Our business team will get back to you with a quote. First orders are paid upfront; company credit becomes available after the third paid order.</p>
        </div>
        <div className="card" style={{ padding: 28 }}>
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
