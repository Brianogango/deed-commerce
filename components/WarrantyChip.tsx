import { getRequestLang } from "@/lib/i18n/request";
import type { WarrantyView } from "@/lib/warranty";

export function WarrantyChip({ w }: { w: WarrantyView }) {
  const sw = getRequestLang() === "sw";
  if (w.status === "active") return <span className="status-chip tone-success">{sw ? `Inatumika · siku ${w.daysLeft}` : `Active · ${w.daysLeft} days`}</span>;
  if (w.status === "pending") return <span className="status-chip tone-warning">{sw ? "Inaanza ukichukua" : "Starts on collection"}</span>;
  if (w.status === "expired") return <span className="status-chip tone-muted">{sw ? "Imeisha" : "Ended"}</span>;
  return <span className="status-chip tone-muted">{sw ? "Hakuna" : "None"}</span>;
}
