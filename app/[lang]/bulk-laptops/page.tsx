import type { Metadata } from "next";
import Link from "@/components/StoreLink";

import { submitLead } from "@/app/actions";
import { Icon } from "@/components/Icon";
import { LandingFaqs, LandingHero, LandingMore, ModelTable } from "@/components/Landing";
import { QuoteForm } from "@/components/QuoteForm";
import { getProducts } from "@/lib/erp/client";
import { BUSINESS_PHOTOS } from "@/lib/home-photos";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { modelRows, renewedLaptops } from "@/lib/landing";
import { storeFaqs } from "@/lib/landing-faqs";
import { serviceTypes } from "@/lib/leads/validate";
import { whatsappLink } from "@/lib/site";

export const revalidate = 60;

export async function generateMetadata({ params }: PageProps<"/[lang]/bulk-laptops">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return {
    title: "Bulk laptops for schools, NGOs and offices in Kenya",
    description: "Refurbished and new laptops in quantity for schools, NGOs and offices: matched, tested machines, a quotation, eTIMS tax invoices, LPOs accepted and one place for warranty.",
    ...pageMeta(lang, "/bulk-laptops"),
  };
}

const STEPS = [
  ["Tell us what you need", "How many, what they'll be used for, your budget and when you need them."],
  ["We send a quotation", "With the models we can supply, how many are ready now and how long the rest will take. Larger orders can be discounted."],
  ["Approve it your way", "Accept online, or send a signed LPO. Each machine is listed by serial number."],
  ["We deliver or you collect", "With an eTIMS tax invoice. Any warranty claim comes back to us, whichever brand it is."],
] as const;

export default async function BulkLaptopsPage() {
  const [products, faq] = await Promise.all([getProducts(), storeFaqs()]);
  const now = Date.now();
  // What can be supplied in number comes first here, not the cheapest.
  const rows = modelRows(renewedLaptops(products, now), now).filter((r) => !r.noKeyboard).sort((a, b) => b.units - a.units);
  const most = rows[0];
  return (
    <div className="container">
      <LandingHero
        crumb="Bulk laptops"
        path="/bulk-laptops"
        eyebrow="Schools, NGOs and offices"
        title="Laptops in bulk, tested and matched"
        sub={`Equip a computer lab or a whole team with the same model, so they're easier to set up and support.${most && most.units >= 5 ? ` We have ${most.units} ${most.name} laptops ready today.` : ""}`}
        photo={BUSINESS_PHOTOS.hero}
        proof={[["laptop", "Matched, tested batches"], ["shield-halved", "eTIMS tax invoice"], ["check", "LPOs accepted"], ["screwdriver-wrench", "Warranty handled by us"]]}
        cta={{ href: "#quote", label: "Get a quotation" }}
        second={{ href: "/business", label: "Open a business account" }}
      />
      <section className="section" aria-labelledby="steps-title">
        <h2 className="t-h2" id="steps-title" style={{ marginBottom: 20 }}>
          How a bulk order works
        </h2>
        <ol className="lp-steps lp-steps--four">
          {STEPS.map(([title, text], i) => (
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
      <ModelTable rows={rows} title="Refurbished laptops ready today" />
      <section className="section guide prose" aria-labelledby="advice">
        <h2 id="advice">For a school computer lab</h2>
        <ul>
          <li>
            <strong>Buy one model.</strong> The same chargers, the same spares and the same setup for every machine saves your IT teacher hours.
          </li>
          <li>
            <strong>Keep one or two spare.</strong> A lesson shouldn&apos;t stop because one laptop is in for repair.
          </li>
          <li>
            <strong>Plan the network and power too.</strong> We also supply <Link href="/c/networking">routers and switches</Link> and install <Link href="/services">cabling and Wi-Fi</Link>.
          </li>
        </ul>
        <p>
          Need new machines instead? We order new laptops and desktops in; see <Link href="/c/laptops">all laptops</Link> or ask in the form below.
        </p>
      </section>
      <section className="section quote-section" id="quote" aria-labelledby="quote-title">
        <div>
          <p className="eyebrow">Get a quotation</p>
          <h2 className="t-h2" id="quote-title" style={{ margin: "8px 0 12px" }}>
            Tell us how many and what for.
          </h2>
          <p className="t-body2">Your request goes straight to our sales team, who reply with questions or a quotation.</p>
        </div>
        <div className="card" style={{ padding: 28 }}>
          <QuoteForm
            action={submitLead.bind(null, "business", "/bulk-laptops")}
            serviceTypes={serviceTypes("business")}
            business
            submitLabel="Ask for a quotation"
            whatsappHref={whatsappLink("Hello Deed, I'd like a quotation for laptops in bulk.")}
            icons={{ check: <Icon name="check" />, alert: <Icon name="exclamation" /> }}
          />
        </div>
      </section>
      <LandingFaqs
        faqs={[
          { q: "Can you supply more than you have in stock?", a: "Ask us. We'll tell you which models we can find in that number and how long it will take, in writing, before you commit." },
          { q: "Do bulk orders get a discount?", a: "Larger orders can be discounted on the quotation. It depends on the model and how many you take, so ask for a quotation with your numbers." },
          { q: "Can we buy on credit?", a: "First orders are paid upfront. Company credit can be opened after your third paid order.", href: "/business" },
          faq.business,
          faq.delivery,
          faq.reliable,
        ]}
      />
      <LandingMore current="/bulk-laptops" />
    </div>
  );
}
