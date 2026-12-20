import { DecideButtons } from "@/components/business/Decide";
import { DecidedNotice } from "@/components/business/DecidedNotice";
import type { RequestLine } from "@/lib/business/requests";
import { can } from "@/lib/business/roles";
import { currentStep, type RouteStep } from "@/lib/business/routing";
import { requireBiz } from "@/lib/business/session";
import { db } from "@/lib/db";
import { KES_NUMBER } from "@/lib/format";

/** Approvals (A4.3): approvers see the credit check up front and decide in one place. */
export default async function ApprovalsPage({
  searchParams,
}: PageProps<"/b/approvals">) {
  const s = await requireBiz("/b/approvals");
  const { decided } = await searchParams;
  const pending = await db.purchaseRequest.findMany({
    where: { organisationId: s.user.organisationId, state: "pending" },
    include: { requester: true },
    orderBy: { createdAt: "asc" },
  });
  return (
    <>
      <h1 className="t-h1" style={{ marginBottom: 16 }}>
        Approvals
      </h1>
      <DecidedNotice
        organisationId={s.user.organisationId}
        number={typeof decided === "string" ? decided : undefined}
      />
      {!can(s.user.roles, "approve") ? (
        <p className="notice notice-info">
          Your role doesn&apos;t approve purchases. These are the requests
          waiting in your organisation.
        </p>
      ) : null}
      {pending.length ? (
        <div className="table-wrap" tabIndex={0}>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Request</th>
                <th scope="col">Requester</th>
                <th scope="col">Cost centre</th>
                <th scope="col">Items</th>
                <th scope="col">KES</th>
                <th scope="col">Credit check</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="visually-hidden">Decide</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {pending.map((r) => {
                const route = r.route as unknown as RouteStep[];
                const step = route[currentStep(route)];
                const mine = s.user.organisation.status === "active" && !!s.user.organisation.erpCompanyId && step?.approverId === s.user.id;
                const lines = r.lines as unknown as RequestLine[];
                return (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.number}</strong>
                    </td>
                    <td>{r.requester.name}</td>
                    <td>{r.costCentre}</td>
                    <td>
                      {lines
                        .map((l) => `${l.quantity} × ${l.name.split(" · ")[0]}`)
                        .join(", ")}
                    </td>
                    <td>
                      <strong>{KES_NUMBER.format(r.total)}</strong>
                    </td>
                    <td>
                      {r.paymentMethod === "upfront" ? (
                        <span className="status-chip tone-muted">
                          Paid upfront
                        </span>
                      ) : r.creditWithin ? (
                        <span className="status-chip tone-success">
                          Within limit
                        </span>
                      ) : (
                        <span className="status-chip tone-warning">
                          Over by {Math.round(r.creditShortfall / 1000)}k
                        </span>
                      )}
                    </td>
                    <td>
                      <span
                        className={`status-chip ${mine ? "tone-info" : "tone-muted"}`}
                      >
                        {mine
                          ? "Awaiting you"
                          : step?.status === "asked"
                            ? "Question asked"
                            : `Needs ${step?.position}`}
                      </span>
                    </td>
                    <td>{mine ? <DecideButtons id={r.id} /> : null}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="card t-body2" style={{ padding: 24 }}>
          Nothing waiting for approval.
        </p>
      )}
      <p className="t-small t-muted" style={{ marginTop: 12 }}>
        Credit is checked when a request is created; the ERP re-confirms it when
        it receives the order.
      </p>
    </>
  );
}
