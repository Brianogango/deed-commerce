import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { HelpNav } from "@/components/HelpNav";
import { Icon } from "@/components/Icon";
import { getLocations } from "@/lib/erp/client";
import type { Location } from "@/lib/erp/types";
import { site, whatsappLink } from "@/lib/site";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Help centre",
  description: "Warranty, returns and refunds, collection and delivery, and paying at Deed Technologies.",
  alternates: { canonical: "/help" },
};

async function loadLocations(): Promise<Location[]> {
  try {
    return await getLocations();
  } catch {
    return [];
  }
}

/**
 * Help centre (A1.19). Return terms are the decided launch policy (§8);
 * a lawyer checks them against the Consumer Protection Act before launch.
 */
export default async function HelpPage() {
  const locations = await loadLocations();
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: "Help", href: "/help" }]} />
      <div className="help-layout">
        <HelpNav />
        <div className="prose" style={{ maxWidth: 820 }}>
          <p className="eyebrow">Help centre</p>
          <h1 className="t-h1" style={{ margin: "8px 0 24px" }}>
            How can we help?
          </h1>

          <h2 id="warranty">Warranty</h2>
          <p>Deed is the one place to go for every warranty claim, whoever made the product.</p>
          <div className="table-wrap" style={{ marginTop: 14 }}>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">Warranty</th>
                  <th scope="col">How a claim works</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Deed-tested renewed</th>
                  <td>6 months from Deed</td>
                  <td>Our workshop repairs or replaces it at no charge.</td>
                </tr>
                <tr>
                  <th scope="row">New, stocked by Deed</th>
                  <td>The manufacturer&apos;s, shown on the product page</td>
                  <td>Bring it to the shop. We log the claim, send it to the manufacturer&apos;s service centre and keep you updated by SMS. Dead on arrival within 7 days: swapped from stock at once.</td>
                </tr>
                <tr>
                  <th scope="row">From a partner</th>
                  <td>The partner&apos;s terms, shown on the product page</td>
                  <td>Through Deed to the partner, with the same updates.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p style={{ marginTop: 14 }}>Warranties are tied to the serial number and your receipt, not to a phone number.</p>

          <h2 id="returns">Returns and refunds</h2>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">Return window</th>
                  <th scope="col">Outcome</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">New, sealed (unopened)</th>
                  <td>7 days, any reason</td>
                  <td>Full refund</td>
                </tr>
                <tr>
                  <th scope="row">New, opened</th>
                  <td>Faulty or not as described</td>
                  <td>Dead on arrival within 7 days: swap from stock. Later faults: warranty.</td>
                </tr>
                <tr>
                  <th scope="row">Deed-tested renewed</th>
                  <td>7 days, any reason, returned as received with accessories</td>
                  <td>Full refund, or swap for another unit</td>
                </tr>
                <tr>
                  <th scope="row">From a partner</th>
                  <td>The partner&apos;s terms shown on the page; at least faulty or not as described</td>
                  <td>Refund or replacement through Deed</td>
                </tr>
                <tr>
                  <th scope="row">Software licences</th>
                  <td>Unused and unactivated only</td>
                  <td>Refund</td>
                </tr>
                <tr>
                  <th scope="row">IT services</th>
                  <td>Covered by the service agreement</td>
                  <td>Re-do or credit</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p style={{ marginTop: 14 }}>Refunds go back to the M-Pesa number you paid from, within one business day of approval.</p>

          <h2 id="collection">Delivery and collection</h2>
          <p>Collect from one of our points, or ask for delivery within Nairobi when you order.</p>
          {locations.length ? (
            <ul className="location-list">
              {locations.map((l) => (
                <li key={l.id} className="card">
                  <Icon name={l.kind === "shop" ? "store" : "location-dot"} />
                  <div>
                    <strong>{l.name}</strong>
                    <p className="t-small">{l.address}</p>
                    <p className="t-small t-muted">{l.hours.map((h) => `${h.days} ${h.hours}`).join(" · ")}</p>
                    <a className="t-small" href={`https://www.google.com/maps/search/?api=1&query=${l.lat},${l.lng}`} rel="noopener">
                      Open in Maps
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}

          <h2 id="memory-and-storage">Choosing memory and storage</h2>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">If you mostly…</th>
                  <th scope="col">Memory</th>
                  <th scope="col">Storage</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Write documents, browse and email</th>
                  <td>8 GB</td>
                  <td>256 GB</td>
                </tr>
                <tr>
                  <th scope="row">Keep many tabs open, use spreadsheets and video calls</th>
                  <td>16 GB</td>
                  <td>512 GB</td>
                </tr>
                <tr>
                  <th scope="row">Edit photos or video, or run design software</th>
                  <td>32 GB</td>
                  <td>1 TB</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p style={{ marginTop: 14 }}>Not sure? Tell us what you use your laptop for on WhatsApp and we&apos;ll suggest a build. Upgrades are fitted and tested in our workshop before collection.</p>

          <h2 id="paying">Paying</h2>
          <p>
            All prices are in Kenyan shillings and include VAT. Every purchase gets a tax invoice through KRA eTIMS; give us your KRA PIN and company name for a business invoice. Order on WhatsApp or at the
            shop and we confirm the price and stock before you pay. Paying online by M-Pesa is coming to this site.
          </p>

          <h2 id="contact">Contact us</h2>
          <p>
            Call or WhatsApp <a href={whatsappLink("Hello Deed")}>{site.phoneDisplay}</a>, or email <a href={`mailto:${site.email}`}>{site.email}</a>. For an office quote, use the{" "}
            <Link href="/services#quote">IT services form</Link>.
          </p>
        </div>
      </div>
    </div>
  );
}
