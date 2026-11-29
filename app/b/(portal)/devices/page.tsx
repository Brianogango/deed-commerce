import { DeviceTable } from "@/components/business/PortalControls";
import { requireBiz } from "@/lib/business/session";
import { getDevices } from "@/lib/erp/business";

/** Devices and bulk repair (A4.7): the organisation's fleet of Deed devices. */
export default async function BizDevicesPage() {
  const s = await requireBiz("/b/devices");
  const id = s.user.organisation.erpCompanyId;
  const devices = id ? await getDevices(id) : [];
  return (
    <DeviceTable
      devices={devices.map((d) => ({
        serialRef: d.serialRef,
        serialMasked: d.serialMasked,
        model: d.model,
        user: d.user,
        status: d.status,
        warranty: d.warranty.status === "active" ? `Active · ${d.warranty.daysLeft} d` : d.warranty.status === "manufacturer" ? "Manufacturer" : "Expired",
        warrantyTone: d.warranty.status === "active" ? "tone-success" : d.warranty.status === "manufacturer" ? "tone-info" : "tone-muted",
      }))}
    />
  );
}
