import { redirect } from "next/navigation";
import { mayPurchase } from "@/lib/business/roles";
import { RequestBuilder } from "@/components/business/RequestBuilder";
import { requireBiz } from "@/lib/business/session";
import { db } from "@/lib/db";
import Link from "next/link";

import { businessCatalogue } from "@/lib/business/catalogue";
import { getQuotation } from "@/lib/erp/business";

/** Cost centres are the company's own departments, as set on its users; Deed doesn't hold its budgets. */
function costCentres(departments: (string | null)[]) {
  const names = [...new Set(departments.map((d) => d?.trim()).filter((d): d is string => Boolean(d)))].sort();
  return [...names.map((d) => ({ code: d.toUpperCase().replace(/[^A-Z0-9]+/g, "-"), label: d })), { code: "GENERAL", label: "General" }];
}

/** New purchase request (A4.2), or accepting a quotation Deed sent (?quotation=number), through the approval rules. */
export default async function NewRequestPage({ searchParams }: PageProps<"/b/requests/new">) {
  const sp = await searchParams;
  const s = await requireBiz("/b/requests/new");
  if (!mayPurchase(s.user)) redirect("/b");
  const id = s.user.organisation.erpCompanyId;
  const wanted = typeof sp.quotation === "string" ? sp.quotation.slice(0, 40) : null;
  const [catalogue, people, addresses, quotation] = await Promise.all([
    id && !wanted ? businessCatalogue() : [],
    db.businessUser.findMany({ where: { organisationId: s.user.organisationId, active: true }, select: { department: true } }),
    db.businessAddress.findMany({ where: { organisationId: s.user.organisationId } }),
    id && wanted ? getQuotation(id, wanted) : null,
  ]);
  const acceptable = quotation && (quotation.status === "ready" || quotation.status === "revised") ? quotation : null;
  if (wanted && !acceptable) {
    return (
      <>
        <h1 className="t-h1" style={{ marginBottom: 16 }}>
          Accept a quotation
        </h1>
        <p className="notice notice-warning">
          <span>
            Quotation {wanted} can&apos;t be accepted{quotation ? ` (it's ${quotation.status})` : ""}. <Link href="/b/quotations">Back to quotations</Link>
          </span>
        </p>
      </>
    );
  }
  return (
    <>
      <h1 className="t-h1" style={{ marginBottom: 16 }}>
        {acceptable ? "Accept a quotation" : "New purchase request"}
      </h1>
      {id && !acceptable && !catalogue.length ? (
        <p className="notice notice-info" style={{ marginBottom: 16 }}>
          <span>The store&apos;s catalogue can&apos;t be read just now. Ask for a quotation and we&apos;ll come back to you.</span>
        </p>
      ) : null}
      <RequestBuilder
        catalogue={catalogue.map((c) => ({ productId: c.productId, name: c.name, category: c.category, price: c.price }))}
        costCentres={costCentres(people.map((p) => p.department))}
        addresses={addresses.map((a) => `${a.label} · ${a.address}`)}
        vatInvoices={s.user.organisation.vatInvoices}
        quotation={acceptable ? { number: acceptable.number, forText: acceptable.forText, validTo: acceptable.validTo, total: acceptable.total ?? acceptable.lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0), lines: acceptable.lines } : undefined}
      />
    </>
  );
}
