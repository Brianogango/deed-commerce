import type { Metadata } from "next";

import { submitLead } from "@/app/actions";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { JsonLd } from "@/components/JsonLd";
import { QuoteForm } from "@/components/QuoteForm";
import { serviceTypes } from "@/lib/leads/validate";
import { whatsappLink } from "@/lib/site";
import { serviceLd } from "@/lib/structured-data";

export const metadata: Metadata = {
  title: "IT services for offices in Nairobi",
  description: "Outsourced IT support, CCTV and network installation, and device setup for offices in Nairobi. Ask Deed for a quote.",
  alternates: { canonical: "/services" },
};

const SERVICES = [
  { id: "support", icon: "headset", name: "IT support contracts", text: "A named team for your office: help desk, updates, backups and on-site visits, on a monthly agreement." },
  { id: "cctv", icon: "video", name: "CCTV installation", text: "Cameras, recorders and remote viewing on your phone, supplied and installed, with a site survey first." },
  { id: "network", icon: "network-wired", name: "Networks and Wi-Fi", text: "Structured cabling, switches and Wi-Fi that reaches every desk, set up and documented." },
  { id: "devices", icon: "laptop", name: "Device setup", text: "New laptops imaged, set up and delivered ready to use, with accounts, email and security in place." },
  { id: "repairs", icon: "screwdriver-wrench", name: "Repairs for offices", text: "Collection, workshop repair and return for a whole fleet, tracked in one place." },
  { id: "software", icon: "compact-disc", name: "Licensed software", text: "Microsoft 365, Office and Windows licences, bought and installed properly." },
];

export default function ServicesPage() {
  const action = submitLead.bind(null, "it_service", "/services");
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: "IT services", href: "/services" }]} />
      <header className="page-hero">
        <p className="eyebrow">IT services</p>
        <h1 className="t-display">Your office IT, looked after.</h1>
        <p className="hero-sub" style={{ maxWidth: 620 }}>
          Deed supports offices across Nairobi: the people who sell you the laptops also set them up, connect them and keep them running.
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
          </li>
        ))}
      </ul>

      <section className="section quote-section" id="quote" aria-labelledby="quote-title">
        <div>
          <p className="eyebrow">Request a quote</p>
          <h2 className="t-h2" id="quote-title" style={{ margin: "8px 0 12px" }}>
            Tell us what you need.
          </h2>
          <p className="t-body2">We'll get back to you with questions or a quote. Your request goes straight to our sales team.</p>
        </div>
        <div className="card" style={{ padding: 28 }}>
          <QuoteForm
            action={action}
            serviceTypes={serviceTypes("it_service")}
            submitLabel="Send request"
            whatsappHref={whatsappLink("Hello Deed, I'd like a quote for IT services.")}
            icons={{ check: <Icon name="check" />, alert: <Icon name="exclamation" /> }}
          />
        </div>
      </section>

      <JsonLd data={SERVICES.map((s) => serviceLd(s.name, s.text, `/services#${s.id}`))} />
    </div>
  );
}
