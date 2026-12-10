import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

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

export const metadata: Metadata = { title: "Deed Business", robots: { index: false } };

/**
 * business.deed.africa (A4): purchasing for organisations, with requesters,
 * approvers, finance and IT administrators under one company account.
 */
export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const s = await requireBiz("/b");
  const org = s.user.organisation;
  const pending = await db.purchaseRequest.findMany({ where: { organisationId: org.id, state: "pending" }, select: { route: true } });
  const mine = pending.filter((p) => (p.route as unknown as RouteStep[]).find((r) => r.status !== "approved")?.approverId === s.user.id).length;
  const initials = s.user.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const primaryRole = (s.user.roles.find((r) => r !== "requester") ?? "requester") as Role;
  const isAdmin = s.user.roles.includes("admin");

  return (
    <div className="biz-app">
      <header className="biz-head">
        <div className="container biz-head-row">
          <Link href="/b" className="biz-brand">
            <Image src="/brand/deed-mark-navy.png" alt="Deed" width={559} height={329} sizes="56px" style={{ height: 26, width: "auto" }} />
            <span>
              <strong>{org.name}</strong>
              <small>Deed business</small>
            </span>
          </Link>
          <span className="biz-user">
            <Link href="/b/profile" className="t-small" title="My profile">
              {s.user.name.split(" ")[0]?.[0]}. {s.user.name.split(" ").slice(-1)[0]} · {s.user.title ?? ROLE_LABEL[primaryRole]}
            </Link>
            <span className="biz-avatar" aria-hidden="true">
              {initials}
            </span>
            <form action={signOutBusiness}>
              <button type="submit" className="link-btn">
                Sign out
              </button>
            </form>
          </span>
        </div>
      </header>
      <div className="container biz-body">
        <BizNav
          items={[
            { href: "/b", label: "Dashboard" },
            { href: "/b/requests/new", label: "New request" },
            { href: "/b/requests", label: "Requests" },
            { href: "/b/approvals", label: "Approvals", badge: mine },
            { href: "/b/quotations", label: "Quotations" },
            { href: "/b/orders", label: "Orders and LPOs" },
            { href: "/b/statements", label: "Statements" },
            { href: "/b/devices", label: "Devices" },
            { href: "/b/catalogues", label: "Catalogues and budgets" },
            { href: "/b/company", label: "Company" },
            ...(isAdmin ? [{ href: "/b/settings", label: "Users and rules" }] : []),
            { href: "/b/profile", label: "My profile" },
          ]}
        />
        <main className="biz-main">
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
                    <strong>Deed is reviewing your organisation</strong>, usually within one working day. You can invite users and set approval rules meanwhile; requests open once it&apos;s approved.
                  </span>
                  {showMockControls() ? <MockApproveOrg /> : null}
                </div>
              ) : null}
              {children}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
