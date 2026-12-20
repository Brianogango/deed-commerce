import { mayPurchase } from "@/lib/business/roles";
import type { Metadata } from "next";
import Link from "next/link";

import { BizShell } from "@/components/business/BizShell";
import { Icon } from "@/components/Icon";
import { BizNav } from "@/components/business/BizNav";
import { MockApproveOrg } from "@/components/business/MockApproveOrg";
import { ResubmitOrg } from "@/components/business/ProfileForms";
import { showMockControls } from "@/lib/business/test-site";
import { signOutBusiness } from "@/app/b/auth-actions";
import type { RouteStep } from "@/lib/business/routing";
import { ROLE_LABEL, type Role } from "@/lib/business/roles";
import { requireBiz } from "@/lib/business/session";
import { db } from "@/lib/db";
import { site } from "@/lib/site";
import { loadStoreProfile } from "@/lib/store-profile";

export const metadata: Metadata = { title: "Deed Business", robots: { index: false } };

/**
 * business.deed.africa (A4): purchasing for organisations, with requesters,
 * approvers, finance and IT administrators under one company account. It sits
 * inside the store's header and footer, with the portal menu built like the store's account menu.
 * The person's name and account link are in the store header, so they aren't repeated here.
 */
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const [s] = await Promise.all([requireBiz("/b"), loadStoreProfile()]);
  const org = s.user.organisation;
  const pending = await db.purchaseRequest.findMany({ where: { organisationId: org.id, state: "pending" }, select: { route: true } });
  const mine = pending.filter((p) => (p.route as unknown as RouteStep[]).find((r) => r.status !== "approved")?.approverId === s.user.id).length;
  const primaryRole = (s.user.roles.find((r) => r !== "requester") ?? "requester") as Role;
  const isAdmin = s.user.roles.includes("admin");

  return (
    <BizShell>
      <div className="container">
        <p className="eyebrow biz-org">
          {org.name} · {s.user.title ?? ROLE_LABEL[primaryRole]}
        </p>
        <BizNav
          groups={[
            { label: "", items: [{ href: "/b", label: "Dashboard", icon: <Icon name="house" /> }] },
            {
              label: "Buying",
              items: [
                ...(mayPurchase(s.user) ? [{ href: "/b/requests/new", label: "New request", icon: <Icon name="plus" /> }] : []),
                { href: "/b/requests", label: "Requests", icon: <Icon name="list" /> },
                { href: "/b/approvals", label: "Approvals", icon: <Icon name="circle-check" />, badge: mine },
                { href: "/b/quotations", label: "Quotations", icon: <Icon name="file-lines" /> },
                { href: "/b/orders", label: "Orders and LPOs", icon: <Icon name="box-open" /> },
              ],
            },
            {
              label: "Finance and devices",
              items: [
                { href: "/b/statements", label: "Statements", icon: <Icon name="file-invoice" /> },
                { href: "/b/catalogues", label: "Price list", icon: <Icon name="tag" /> },
                { href: "/b/devices", label: "Devices", icon: <Icon name="laptop" /> },
                { href: "/b/repairs", label: "Repairs", icon: <Icon name="screwdriver-wrench" /> },
              ],
            },
            {
              label: "Settings",
              items: [
                { href: "/b/company", label: "Company", icon: <Icon name="building" /> },
                ...(isAdmin ? [{ href: "/b/settings", label: "Users and rules", icon: <Icon name="users" /> }] : []),
                { href: "/b/profile", label: "My profile", icon: <Icon name="user" /> },
              ],
            },
          ]}
          footer={
            <form action={signOutBusiness} className="account-nav-signout">
              <button type="submit" className="account-nav-link">
                <Icon name="arrow-left" />
                <span>Sign out</span>
              </button>
            </form>
          }
        />
        <div className="biz-main">
          {org.status === "declined" ? (
            <section className="card stack-3" style={{ padding: 24 }}>
              <h1 className="t-h2">Deed couldn&apos;t approve {org.name}</h1>
              {org.declineReason ? <p className="t-body2">{org.declineReason}</p> : null}
              <p className="t-body2">
                Correct the details below and send them back for review, or call us on {site.phoneDisplay}. Nothing was charged.
              </p>
              {isAdmin ? <ResubmitOrg name={org.name} kraPin={org.kraPin} registrationNumber={org.registrationNumber ?? ""} /> : <p className="t-small t-muted">Your administrator can correct the details and send them again.</p>}
            </section>
          ) : (
            <>
              {org.status !== "active" ? (
                <div className="notice notice-warning" style={{ marginBottom: 18, flexWrap: "wrap" }}>
                  <span>
                    <strong>Deed is reviewing your organisation</strong>, usually within one working day. Your administrator can invite users and set approval rules while you wait. Purchase requests open after approval.
                  </span>
                  {showMockControls() ? <MockApproveOrg /> : null}
                </div>
              ) : null}
              {children}
            </>
          )}
        </div>
      </div>
    </BizShell>
  );
}
