import { AgentDenied } from "@/components/AgentDenied";
import { ParcelScanner } from "@/components/agent/ParcelScanner";
import { Icon } from "@/components/Icon";
import { requireAgent } from "@/lib/agent-session";

export default async function ScanPage() {
  const { agent } = await requireAgent("/xpress/app/scan");
  if (!agent) return <AgentDenied />;
  return (
    <>
      <h1 className="t-h1" style={{ margin: "8px 0 18px" }}>
        Scan parcel
      </h1>
      <ParcelScanner icons={{ check: <Icon name="check" />, alert: <Icon name="exclamation" /> }} />
    </>
  );
}
