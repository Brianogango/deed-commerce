import type { Metadata } from "next";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy notice",
  alternates: { canonical: "/privacy" },
};

// TODO(phase 0): replace with the full privacy policy once Deed is registered with the ODPC
// and the policy has been reviewed (plan §18.1, §19 item 5). Keep this page truthful about
// what the site collects at each phase.
export default function PrivacyPage() {
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: "Privacy", href: "/privacy" }]} />
      <div className="prose">
        <h1 className="t-h1" style={{ margin: "8px 0 24px" }}>
          Privacy notice
        </h1>
        <p>
          This site does not have customer accounts yet. When you send a quote request, we receive the details you type in the form: your name, phone number, email address if you give one, your company and
          what you need. They go to Deed&apos;s sales team so we can answer you, and are not used for anything else or shared with anyone outside Deed.
        </p>
        <p>
          When you order on WhatsApp, your messages are handled under WhatsApp&apos;s own terms and by the Deed staff who answer them.
        </p>
        <p>
          To see, correct or delete what we hold about you, email <a href={`mailto:${site.email}`}>{site.email}</a>. Deed&apos;s full privacy policy under the Kenya Data Protection Act, 2019 will be published here.
        </p>
      </div>
    </div>
  );
}
