import { ActionButton } from "@/components/ActionButton";
import { AddAddressForm, CompanyAddressForm, DocEmailsForm } from "@/components/business/ProfileForms";
import { removeAddressAction, setVatInvoicesAction } from "@/app/b/portal-actions";
import { can } from "@/lib/business/roles";
import { requireBiz } from "@/lib/business/session";
import { db } from "@/lib/db";
import { site } from "@/lib/site";

const STATUS = { active: ["Approved", "tone-success"], pending_review: ["Under review", "tone-warning"], declined: ["Declined", "tone-error"] } as const;

/** The organisation's details and delivery addresses. Legal details are on tax invoices, so Deed changes them. */
export default async function CompanyPage() {
  const s = await requireBiz("/b/company");
  const org = s.user.organisation;
  const admin = can(s.user.roles, "admin");
  const [addresses, finance] = await Promise.all([
    db.businessAddress.findMany({ where: { organisationId: org.id }, orderBy: { label: "asc" } }),
    admin ? db.businessUser.findMany({ where: { organisationId: org.id, active: true, roles: { has: "finance" } }, select: { email: true }, take: 5 }) : [],
  ]);
  const [label, tone] = STATUS[org.status as keyof typeof STATUS] ?? STATUS.pending_review;
  return (
    <>
      <h1 className="t-h1" style={{ marginBottom: 16 }}>
        Company
      </h1>
      <section className="card stack-3" style={{ padding: 18 }}>
        <div className="section-head">
          <h2 className="t-h3">{org.name}</h2>
          <span className={`status-chip ${tone}`}>{label}</span>
        </div>
        <dl className="biz-facts">
          <div>
            <dt>KRA PIN</dt>
            <dd>{org.kraPin}</dd>
          </div>
          <div>
            <dt>Registration number</dt>
            <dd>{org.registrationNumber ?? "—"}</dd>
          </div>
          {admin ? null : (
            <div>
              <dt>Registered office</dt>
              <dd>{org.address ?? "—"}</dd>
            </div>
          )}
        </dl>
        <p className="t-small t-muted">
          The legal name, KRA PIN and registration number are on your eTIMS tax invoices, so Deed changes them. Call {site.phoneDisplay} or write to <a href={`mailto:${site.email}`}>{site.email}</a>.
        </p>
        {admin ? <CompanyAddressForm address={org.address ?? ""} /> : null}
      </section>

      <section className="card stack-3" style={{ padding: 18, marginTop: 16 }} aria-labelledby="vat-head">
        <div className="section-head">
          <h2 className="t-h3" id="vat-head">
            VAT invoices
          </h2>
          <span className={`status-chip ${org.vatInvoices ? "tone-success" : "tone-muted"}`}>{org.vatInvoices ? "On" : "Off"}</span>
        </div>
        <p className="t-body2">
          {org.vatInvoices
            ? "16% VAT is added to every order from the price list, and shows on its invoice so you can claim it. Quotations from Deed already state their own VAT."
            : "Prices are without VAT. Turn this on if your company needs VAT invoices: 16% VAT is then added to every order and shown on its invoice."}
        </p>
        {admin ? (
          <ActionButton action={setVatInvoicesAction} fields={{ on: org.vatInvoices ? "0" : "1" }} className="btn btn-outline">
            {org.vatInvoices ? "Stop adding VAT" : "Add VAT to our orders"}
          </ActionButton>
        ) : (
          <p className="t-small t-muted">An administrator can change this.</p>
        )}
      </section>

      {admin ? (
        <div style={{ marginTop: 16 }}>
          <DocEmailsForm saved={org.docEmails} suggested={finance.map((u) => u.email)} />
        </div>
      ) : null}

      <h2 className="t-h2" style={{ margin: "28px 0 12px" }}>
        Delivery addresses
      </h2>
      {addresses.length ? (
        <ul className="card account-list" style={{ padding: "6px 18px" }}>
          {addresses.map((a) => (
            <li key={a.id}>
              <span>
                <strong>{a.label}</strong>
                <span className="t-small t-muted">{a.address}</span>
              </span>
              {admin ? (
                <ActionButton action={removeAddressAction} fields={{ id: a.id }}>
                  Remove
                </ActionButton>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="t-body2">No delivery addresses yet. New ones from purchase requests are saved here too.</p>
      )}
      {admin ? (
        <div style={{ marginTop: 16 }}>
          <AddAddressForm />
        </div>
      ) : null}
    </>
  );
}
