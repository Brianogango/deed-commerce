import { DeviceTable } from "@/components/business/PortalControls";
import { requireBiz } from "@/lib/business/session";
import { db } from "@/lib/db";
import { getDevices } from "@/lib/erp/business";

/** Devices and bulk repair (A4.7): the organisation's fleet of Deed devices, and who has each one. */
export default async function BizDevicesPage() {
  const s = await requireBiz("/b/devices");
  const id = s.user.organisation.erpCompanyId;
  const [devices, assigned, people] = await Promise.all([
    id ? getDevices(id) : [],
    db.businessDeviceAssignment.findMany({ where: { organisationId: s.user.organisationId } }),
    db.businessUser.findMany({ where: { organisationId: s.user.organisationId, active: true }, select: { name: true }, orderBy: { name: "asc" } }),
  ]);
  const who = new Map(assigned.map((a) => [a.serialRef, a.userName]));
  return (
    <DeviceTable
      canAssign={s.user.roles.some((r) => r === "admin" || r === "approver" || r === "finance")}
      people={people.map((p) => p.name)}
      devices={devices.map((d) => ({
        serialRef: d.serialRef,
        serialMasked: d.serialMasked,
        model: d.model,
        // The company's own record wins; the ERP rarely knows who has a machine.
        user: who.get(d.serialRef) ?? (d.user && d.user !== "—" ? d.user : ""),
        status: d.status,
        warranty: d.warranty.status === "active" ? `Active · ${d.warranty.daysLeft} d` : d.warranty.status === "manufacturer" ? "Manufacturer" : "Expired",
        warrantyTone: d.warranty.status === "active" ? "tone-success" : d.warranty.status === "manufacturer" ? "tone-info" : "tone-muted",
      }))}
    />
  );
}
