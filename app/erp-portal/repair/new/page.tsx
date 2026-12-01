import { safeReturnPath } from "@/lib/site";
import { maskPhone } from "@/lib/auth/tokens";
import { db } from "@/lib/db";
import { verifyMockPortalToken } from "@/lib/erp/repairs";

import { BookRepairForm } from "../../forms";

/** Sample ERP: book a repair. A signed link from the store means no phone number or device to type. */
export default async function SampleBookRepair({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const phone = verifyMockPortalToken(sp.t);
  const unit = sp.serial;
  const item =
    phone && unit
      ? await db.orderItem.findFirst({ where: { OR: [{ erpUnitId: unit }, { erpProductId: unit }], order: { customer: { phone } } }, select: { name: true, serialMasked: true } })
      : null;
  const back = safeReturnPath(sp.back, "/account/repairs");
  return (
    <div className="portal-grid">
      <a className="back-link" href={back}>
        ← Back to your Deed account
      </a>
      <div className="card portal-card">
        {phone ? <span className="status-chip tone-success">Signed in · {maskPhone(phone)}</span> : null}
        <h1 className="t-h2" style={{ margin: "8px 0 4px" }}>
          Book a repair
        </h1>
        <p className="t-small t-muted" style={{ marginBottom: 16 }}>
          We diagnose it, send a written quote with photos, and start only when you approve.
        </p>
        <BookRepairForm t={sp.t ?? ""} signedIn={Boolean(phone)} device={item?.name.split(" · ")[0] ?? ""} serialMasked={item?.serialMasked ?? ""} back={back} />
      </div>
    </div>
  );
}
