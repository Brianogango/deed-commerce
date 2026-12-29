import Link from "next/link";

import { AgentDenied } from "@/components/AgentDenied";
import { Icon } from "@/components/Icon";
import { LEAD_KINDS, LEAD_STATUS, type LeadKind } from "@/lib/agent-app";
import { requireAgent } from "@/lib/agent-session";
import { db } from "@/lib/db";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

/** Leads (A5.6): customers the agent referred for things they can't buy on the spot. */
export default async function LeadsPage({ searchParams }: PageProps<"/[lang]/xpress/app/leads">) {
  const { agent } = await requireAgent("/xpress/app/leads");
  if (!agent) return <AgentDenied />;
  const leads = await db.agentLead.findMany({ where: { agentId: agent.agentId }, orderBy: { createdAt: "desc" }, take: 50 });
  const added = (await searchParams).added === "1";
  return (
    <div className="stack-3">
      <h1 className="t-h2">My leads</h1>
      {added ? (
        <p className="notice notice-success" role="status">
          <span>Sent to Deed sales. They&apos;ll call the customer, usually the same day.</span>
        </p>
      ) : null}
      {leads.length ? (
        <ul className="sell-list card">
          {leads.map((l) => {
            const kind = LEAD_KINDS[l.kind as LeadKind] ?? LEAD_KINDS.other;
            const status = LEAD_STATUS[l.status as keyof typeof LEAD_STATUS] ?? LEAD_STATUS.new;
            return (
              <li key={l.id}>
                <span className="lead-icon" aria-hidden="true">
                  <Icon name={kind.icon} />
                </span>
                <span>
                  <strong>
                    {kind.label} · {l.title}
                  </strong>
                  <span className="t-small t-muted">{[l.detail, l.customerName].filter(Boolean).join(" · ")}</span>
                </span>
                <span className={`status-chip ${status[1]}`}>{status[0]}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="t-body2 card" style={{ padding: 18 }}>
          No leads yet. When a customer asks for something you can&apos;t sell on the spot (a repair, ten office PCs, a trade-in), add it here.
        </p>
      )}
      <p className="notice notice-info">
        <Icon name="wallet" />
        <span>You earn the referral fee when the lead becomes a paid sale.</span>
      </p>
      <Link href="/xpress/app/leads/new" className="btn btn-secondary btn-lg btn-block">
        New lead
      </Link>
    </div>
  );
}
