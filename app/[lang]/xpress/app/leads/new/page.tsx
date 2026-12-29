import { AgentDenied } from "@/components/AgentDenied";
import { LeadForm } from "@/components/agent/LeadForm";
import { requireAgent } from "@/lib/agent-session";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

export default async function NewLeadPage() {
  const { agent } = await requireAgent("/xpress/app/leads/new");
  if (!agent) return <AgentDenied />;
  return <LeadForm />;
}
