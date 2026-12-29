import Link from "next/link";

import { AgentDenied } from "@/components/AgentDenied";
import { Icon } from "@/components/Icon";
import { requireAgent } from "@/lib/agent-session";
import { getLocations } from "@/lib/erp/client";
import { site, whatsappLink } from "@/lib/site";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

/** More (A5.9, in part): Academy, leads, shop location and hours, support. Merchandise orders come later. */
export default async function MorePage() {
  const { agent } = await requireAgent("/xpress/app/more");
  if (!agent) return <AgentDenied />;
  const point = (await getLocations().catch(() => [])).find((l) => l.id === agent.pointId);
  const rows = [
    { href: "/xpress/app/training", icon: "graduation-cap", title: "Academy", text: "Short courses; required ones unlock selling" },
    { href: "/xpress/app/leads", icon: "user-plus", title: "Leads", text: "Customers you referred to Deed" },
    { href: "/xpress/app/scan", icon: "magnifying-glass", title: "Scan parcels in", text: "Receive from the rider" },
  ];
  return (
    <div className="stack-3">
      <h1 className="t-h2">More</h1>
      <ul className="sell-list card">
        {rows.map((r) => (
          <li key={r.href}>
            <span className="lead-icon" aria-hidden="true">
              <Icon name={r.icon} />
            </span>
            <span>
              <Link href={r.href}>
                <strong>{r.title}</strong>
              </Link>
              <span className="t-small t-muted">{r.text}</span>
            </span>
            <Icon name="chevron-right" />
          </li>
        ))}
      </ul>
      <section className="card" style={{ padding: 18 }}>
        <h2 className="t-h3">Your point</h2>
        <p className="t-body2">{point ? `${point.name} · ${point.address}` : agent.pointName}</p>
        {point ? <p className="t-small t-muted">{point.hours.map((h) => `${h.days} ${h.hours}`).join(" · ")}</p> : null}
        <p className="t-small t-muted">To change your hours or location, contact Deed; it&apos;s updated in your agent record.</p>
      </section>
      <a className="btn btn-outline btn-block" href={whatsappLink(`Hello Deed, this is ${agent.name}, Deed Xpress agent at ${agent.pointName}.`)} rel="noopener">
        <Icon name="whatsapp" /> Deed agent support
      </a>
      <p className="t-small t-muted">Support: {site.phoneDisplay}</p>
    </div>
  );
}
