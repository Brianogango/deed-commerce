import { redirect } from "next/navigation";

import { AddRule, InviteUser, ToggleRule, UserActions } from "@/components/business/PortalControls";
import { can, ROLE_LABEL, type Role } from "@/lib/business/roles";
import { requireBiz } from "@/lib/business/session";
import { db } from "@/lib/db";

const KES = new Intl.NumberFormat("en-KE");

/** Users, roles and approval rules (A4.8). */
export default async function SettingsPage() {
  const s = await requireBiz("/b/settings");
  if (!can(s.user.roles, "admin")) redirect("/b");
  const [users, rules, invites] = await Promise.all([
    db.businessUser.findMany({ where: { organisationId: s.user.organisationId }, orderBy: { createdAt: "asc" } }),
    db.approvalRule.findMany({ where: { organisationId: s.user.organisationId }, orderBy: [{ offCatalogue: "asc" }, { minAmount: "asc" }] }),
    db.businessInvite.findMany({ where: { organisationId: s.user.organisationId, acceptedAt: null, expiresAt: { gt: new Date() } } }),
  ]);
  const active = users.filter((u) => u.active);
  const titles = [...new Set(["Department head", "Finance head", "Managing Director", "Procurement", ...rules.flatMap((r) => r.steps)])];
  return (
    <>
      <h1 className="t-h1" style={{ marginBottom: 16 }}>
        Users and approval rules
      </h1>
      <section className="table-wrap" aria-labelledby="users" tabIndex={0}>
        <table className="table">
          <caption id="users" className="visually-hidden">
            Users
          </caption>
          <thead>
            <tr>
              <th scope="col">User</th>
              <th scope="col">Position</th>
              <th scope="col">Roles</th>
              <th scope="col">Second factor</th>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} style={u.active ? undefined : { opacity: 0.55 }}>
                <th scope="row" style={{ color: "var(--ink)", fontWeight: 700 }}>
                  {u.name}
                  <span className="t-small t-muted" style={{ display: "block", fontWeight: 400 }}>
                    {u.email}
                  </span>
                </th>
                <td>{u.title ?? "—"}</td>
                <td>{u.roles.map((r) => ROLE_LABEL[r as Role] ?? r).join(", ")}</td>
                <td>{u.totpEnabledAt ? <span className="status-chip tone-success">Authenticator on</span> : <span className="status-chip tone-muted">Not set up</span>}</td>
                <td>{u.active && u.id !== s.user.id ? <UserActions userId={u.id} others={active.filter((o) => o.id !== u.id).map((o) => ({ id: o.id, name: o.name }))} hasMfa={Boolean(u.totpEnabledAt)} /> : u.active ? <span className="t-small t-muted">You</span> : <span className="t-small t-muted">Deactivated</span>}</td>
              </tr>
            ))}
            {invites.map((i) => (
              <tr key={i.id}>
                <th scope="row" style={{ color: "var(--muted)", fontWeight: 400 }}>
                  {i.email}
                </th>
                <td>{i.title ?? "—"}</td>
                <td>{i.roles.map((r) => ROLE_LABEL[r as Role] ?? r).join(", ")}</td>
                <td>
                  <span className="status-chip tone-warning">Invited</span>
                </td>
                <td />
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <div style={{ marginTop: 16 }}>
        <InviteUser titles={titles} />
      </div>

      <h2 className="t-h2" style={{ margin: "32px 0 12px" }}>
        Approval rules
      </h2>
      <div className="table-wrap" tabIndex={0}>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Who approves</th>
              <th scope="col">Status</th>
              <th scope="col">
                <span className="visually-hidden">Change</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => (
              <tr key={r.id}>
                <th scope="row" style={{ color: "var(--ink)", fontWeight: 700 }}>
                  {r.offCatalogue ? "Any off-catalogue item" : r.maxAmount === null ? `Over KES ${KES.format(r.minAmount)}` : r.minAmount === 0 ? `Up to KES ${KES.format(r.maxAmount)}` : `KES ${KES.format(r.minAmount)} – ${KES.format(r.maxAmount)}`}
                </th>
                <td>{r.steps.join(", then ")}</td>
                <td>
                  <span className={`status-chip ${r.active ? "tone-success" : "tone-muted"}`}>{r.active ? "Active" : "Off"}</span>
                </td>
                <td>
                  <ToggleRule id={r.id} active={r.active} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ marginTop: 16 }}>
        <AddRule />
      </div>
    </>
  );
}
