import Link from "next/link";

import { MockDecideCredit } from "@/components/business/MockApproveOrg";
import { CreditForm } from "@/components/business/ProfileForms";
import { CREDIT_FORM_NEEDS } from "@/lib/business/credit-form";
import { formatKes } from "@/lib/format";
import { can } from "@/lib/business/roles";
import { requireBiz } from "@/lib/business/session";
import { showMockControls } from "@/lib/business/test-site";
import { nationalPhone } from "@/lib/phone";
import { creditHasLimit, creditHasPeriod, erpReads, getCompany, PAID_ORDERS_FOR_CREDIT, paysUpfront } from "@/lib/erp/business";

/** Company credit: upfront until the third paid order, then an application Deed decides in the ERP. */
export default async function CreditPage({ searchParams }: PageProps<"/b/credit">) {
  const s = await requireBiz("/b/credit");
  const { started } = await searchParams;
  const org = s.user.organisation;
  const erp = erpReads();
  const company = org.erpCompanyId && org.status === "active" ? await erp.read("company", getCompany(org.erpCompanyId), null) : null;
  const mayApply = can(s.user.roles, "pay") || can(s.user.roles, "admin");
  const app = company?.creditApplication;
  return (
    <>
      <h1 className="t-h1" style={{ marginBottom: 16 }}>
        Company credit
      </h1>
      {erp.failed.length ? (
        <p className="notice notice-warning" role="status">
          We couldn&apos;t reach Deed&apos;s system just now, so your credit can&apos;t be shown. Refresh in a minute.
        </p>
      ) : !company ? (
        <p className="t-body2">Credit opens after Deed approves your organisation and you&apos;ve paid {PAID_ORDERS_FOR_CREDIT} orders upfront.</p>
      ) : !paysUpfront(company) ? (
        <section className="card stack-3" style={{ padding: 18 }}>
          {creditHasLimit(company) ? (
            <p className="t-body2">
              You have a credit line of {formatKes(company.creditLimit)}, with {formatKes(Math.max(0, company.creditLimit - company.creditUsed))} available, and {company.creditTermsDays} days to pay each invoice. Approved requests are ordered on credit and invoiced to your <Link href="/b/statements">statement</Link>.
            </p>
          ) : (
            <p className="t-body2">
              You buy on {company.creditTermsDays}-day credit with no set limit: each invoice is due {company.creditTermsDays} days after it is issued. Approved requests are ordered on credit and invoiced to your <Link href="/b/statements">statement</Link>.
            </p>
          )}
          {company.creditUsed > 0 ? (
            <p className="t-small t-muted">
              In use: {formatKes(company.creditUsed)}
              {company.creditOrdered ? `, of which ${formatKes(company.creditOrdered)} is ordered and not invoiced yet` : ""}.{creditHasLimit(company) ? " A request over what is available waits for Deed's finance team to approve it." : ""}
            </p>
          ) : null}
          {company.overdue > 0 ? (
            <p className="notice notice-warning">
              {formatKes(company.overdue)} is past its due date. {creditHasPeriod(company) ? "New credit orders wait for Deed's finance team until it is settled." : "Please settle it."}
            </p>
          ) : null}
        </section>
      ) : app?.status === "under_review" ? (
        <section className="card stack-3" style={{ padding: 18 }}>
          {started ? <p className="notice notice-success">Application {app.reference} is open. One more step: Deed&apos;s full form.</p> : null}
          {app.formUrl ? (
            <>
              <p className="t-body2">
                <strong>{app.formStep === "info_requested" ? `Deed asked for more on application ${app.reference}.` : `Complete application ${app.reference} on Deed's form.`}</strong> It asks for {CREDIT_FORM_NEEDS}. You can save it and come back; the link stays valid for 30 days.
              </p>
              <a href={app.formUrl} className="btn btn-secondary" target="_blank" rel="noopener">
                {app.formStep === "info_requested" ? "Send what Deed asked for ↗" : "Open the credit application form ↗"}
              </a>
            </>
          ) : (
            <p className="t-body2">
              <strong>Application {app.reference} is with Deed.</strong> You asked for {formatKes(app.requestedLimit)}. Deed&apos;s finance team reviews it and may call your contact. Orders are paid upfront until then.
            </p>
          )}
          {showMockControls() ? <MockDecideCredit /> : null}
        </section>
      ) : company.paidOrders < PAID_ORDERS_FOR_CREDIT ? (
        <section className="card stack-3" style={{ padding: 18 }}>
          <p className="t-body2">
            Orders are paid upfront for now. After {PAID_ORDERS_FOR_CREDIT} paid orders you can apply for credit here: you&apos;ve paid {company.paidOrders}.
          </p>
          <div className="meter-track" aria-hidden="true">
            <span style={{ width: `${Math.round((company.paidOrders / PAID_ORDERS_FOR_CREDIT) * 100)}%` }} />
          </div>
        </section>
      ) : (
        <>
          {app?.status === "declined" ? <p className="notice notice-warning">Deed declined application {app.reference}. {app.note}</p> : null}
          {mayApply ? (
            <CreditForm contactName={s.user.name} contactPhone={s.user.phone ? nationalPhone(s.user.phone) : ""} />
          ) : (
            <p className="t-body2">You&apos;ve paid {company.paidOrders} orders, so your organisation can apply for credit. Ask finance or your administrator to apply here.</p>
          )}
        </>
      )}
    </>
  );
}
