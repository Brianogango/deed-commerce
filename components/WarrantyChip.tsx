import type { WarrantyView } from "@/lib/warranty";

export function WarrantyChip({ w }: { w: WarrantyView }) {
  if (w.status === "active") return <span className="status-chip tone-success">Active · {w.daysLeft} days</span>;
  if (w.status === "pending") return <span className="status-chip tone-warning">Starts on collection</span>;
  if (w.status === "expired") return <span className="status-chip tone-muted">Ended</span>;
  return <span className="status-chip tone-muted">None</span>;
}
