import { AgentDenied } from "@/components/AgentDenied";
import { LeadForm } from "@/components/agent/LeadForm";
import { requireAgent } from "@/lib/agent-session";

export default async function NewLeadPage() {
  const { agent } = await requireAgent("/xpress/app/leads/new");
  if (!agent) return <AgentDenied />;
  return <LeadForm />;
}
