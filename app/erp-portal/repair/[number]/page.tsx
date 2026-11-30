import { safeReturnPath } from "@/lib/site";
import { maskPhone } from "@/lib/auth/tokens";
import { mockRepair, verifyMockPortalToken } from "@/lib/erp/repairs";
import { formatKes } from "@/lib/format";

import { approveQuote, workshopStep } from "../../actions";
import { TrackRepairForm } from "../../forms";

const STATE: Record<string, string> = { booked: "Booked: bring it in", diagnosing: "Being diagnosed", quote_ready: "Quote ready", approved: "Approved: repair booked", in_repair: "Being repaired", ready: "Ready to collect", collected: "Collected", declined: "Quote declined", cancelled: "Cancelled" };

/** Sample ERP: one repair, as the ERP portal page shows it (A3.9). */
export default async function SampleRepair({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { number } = await params;
  const sp = await searchParams;
  const phone = verifyMockPortalToken(sp.t);
  const r = mockRepair(decodeURIComponent(number));
  const back = safeReturnPath(sp.back, "/account/repairs");
  if (!phone || !r || r.phone !== phone) {
    return (
      <div className="card portal-card" style={{ maxWidth: 460 }}>
        <h1 className="t-h3">Find your repair</h1>
        <p className="t-small t-muted" style={{ margin: "4px 0 14px" }}>
          Enter the reference from your SMS and the phone number you booked with.
        </p>
        <TrackRepairForm />
      </div>
    );
  }
  const part = r.quote ? r.quote - 1_500 : 0;
  return (
    <div className="portal-grid">
      <a className="back-link" href={back}>
        ← Back to your Deed account
      </a>
      <div className="portal-cols">
        <div className="card portal-card">
          <span className="status-chip tone-success">Signed in · {maskPhone(phone)}</span>
          <h1 className="t-h3" style={{ margin: "8px 0 2px" }}>
            Repair {r.number}
          </h1>
          <p className="t-small t-muted">
            {r.device} · reported: {r.reported}
          </p>
          <dl className="outcome-rows" style={{ marginTop: 12 }}>
            <div>
              <dt>Status</dt>
              <dd>{STATE[r.state]}</dd>
            </div>
            {r.quote ? (
              <>
                <div>
                  <dt>Diagnosis</dt>
                  <dd>Charging port</dd>
                </div>
                <div>
                  <dt>Part</dt>
                  <dd>{formatKes(part)}</dd>
                </div>
                <div>
                  <dt>Labour</dt>
                  <dd>{formatKes(1_500)}</dd>
                </div>
                <div>
                  <dt>Quote</dt>
                  <dd>
                    <strong>{formatKes(r.quote)}</strong>
                  </dd>
                </div>
              </>
            ) : null}
          </dl>
        </div>
        <div className="card portal-card">
          {r.state === "quote_ready" ? (
            <form action={approveQuote} className="stack-3">
              <h2 className="t-h3">Approve the quote</h2>
              <p className="t-small t-muted">Diagnosis report (PDF) with photos is attached.</p>
              <input type="hidden" name="number" value={r.number} />
              <input type="hidden" name="t" value={sp.t} />
              <input type="hidden" name="back" value={back} />
              <button type="submit" className="btn btn-primary btn-lg btn-block">
                Approve and pay by M-Pesa
              </button>
              <p className="t-small t-muted">Your Deed account updates as soon as you approve.</p>
            </form>
          ) : (
            <>
              <h2 className="t-h3">{STATE[r.state]}</h2>
              <p className="t-small t-muted">{sp.approved ? "Approved and paid. We'll SMS you when it's ready to collect." : "We'll SMS you at each step."}</p>
            </>
          )}
        </div>
      </div>
      <div className="dev-panel" role="note">
        <strong>Test site: play the ERP workshop</strong>
        <form action={workshopStep} className="chips">
          <input type="hidden" name="number" value={r.number} />
          <input type="hidden" name="t" value={sp.t} />
          <input type="hidden" name="back" value={back} />
          {r.state === "booked" || r.state === "diagnosing" ? (
            <button type="submit" name="step" value="diagnose" className="chip chip-sm">
              Technician diagnoses (quote ready)
            </button>
          ) : null}
          {["approved", "in_repair", "ready"].includes(r.state) ? (
            <button type="submit" name="step" value="next" className="chip chip-sm">
              Next workshop step
            </button>
          ) : null}
        </form>
      </div>
    </div>
  );
}
