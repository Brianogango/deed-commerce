import Link from "next/link";
import { notFound } from "next/navigation";

import { AgentDenied } from "@/components/AgentDenied";
import { HandoverForm } from "@/components/agent/HandoverForm";
import { Icon } from "@/components/Icon";
import { listParcels } from "@/lib/agents";
import { requireAgent } from "@/lib/agent-session";
import { whatsappLink } from "@/lib/site";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

export default async function HandoverPage({ params }: PageProps<"/[lang]/xpress/app/parcels/[number]">) {
  const { number } = await params;
  const { agent } = await requireAgent(`/xpress/app/parcels/${number}`);
  if (!agent) return <AgentDenied />;
  const parcel = (await listParcels(agent)).find((p) => p.orderNumber === number);
  if (!parcel) notFound();

  return (
    <>
      <Link href="/xpress/app/parcels" className="back-link">
        ‹ Parcels
      </Link>
      <h1 className="t-h2" style={{ margin: "4px 0 16px" }}>
        Hand over {parcel.orderNumber}
      </h1>
      <dl className="outcome-rows card" style={{ marginBottom: 20 }}>
        <div>
          <dt>Customer</dt>
          <dd>{parcel.customer}</dd>
        </div>
        <div>
          <dt>Payment</dt>
          <dd>{parcel.paid ? "Paid · booked" : "Not paid · cannot be released"}</dd>
        </div>
        <div>
          <dt>Item</dt>
          <dd>
            {parcel.items}
            {parcel.serial ? ` · S/N ${parcel.serial}` : ""}
          </dd>
        </div>
      </dl>
      {parcel.stage !== "ready" ? (
        <p className="notice notice-warning">Scan this parcel in first: it hasn&apos;t been received at your point.</p>
      ) : parcel.paid ? (
        <HandoverForm order={parcel.orderNumber} supportHref={whatsappLink(`Deed Xpress ${agent.pointName}: help with hand-over of ${parcel.orderNumber}`)} icons={{ check: <Icon name="check" />, xmark: <Icon name="xmark" /> }} />
      ) : (
        <p className="notice notice-error">This order isn&apos;t paid. Never take cash or M-Pesa to your own number for Deed goods.</p>
      )}
    </>
  );
}
