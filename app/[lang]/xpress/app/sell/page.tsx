import Link from "next/link";

import { AgentDenied } from "@/components/AgentDenied";
import { SellBuilder } from "@/components/agent/SellBuilder";
import { Icon } from "@/components/Icon";
import { sellUnlocked } from "@/lib/academy";
import { sellCatalogue } from "@/lib/agent-app";
import { requireAgent } from "@/lib/agent-session";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

/** Sell (A5.3): catalogue with commission, cart, payment link. Opens once the required courses are passed (A5.8). */
export default async function SellPage() {
  const { agent } = await requireAgent("/xpress/app/sell");
  if (!agent) return <AgentDenied />;
  const gate = await sellUnlocked(agent.agentId);
  if (!gate.ok) {
    return (
      <div className="card stack-3" style={{ padding: 22 }}>
        <h1 className="t-h2">Sell opens after your required courses</h1>
        <p className="t-body2">Finish {gate.missing.map((c) => `“${c.title}”`).join(" and ")} in the Academy. They take a few minutes and cover handling Deed&apos;s orders and money safely.</p>
        <Link href="/xpress/app/training" className="btn btn-primary btn-block">
          Go to the Academy
        </Link>
      </div>
    );
  }
  const { items, groups } = await sellCatalogue();
  return <SellBuilder items={items} groups={groups} pointName={agent.pointName.split(",")[0]!} icons={{ item: <Icon name="laptop" />, wallet: <Icon name="wallet" />, shield: <Icon name="shield-halved" />, back: <Icon name="chevron-left" /> }} />;
}
