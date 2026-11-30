import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { TradeInFlow } from "@/components/tradein/TradeInFlow";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Trade in your laptop",
  description: "Value your laptop online in a minute, then bring it to a Deed shop or Xpress point. Get Deed store credit (+10%) or M-Pesa after inspection.",
  alternates: { canonical: "/trade-in" },
};

/** Trade-in (A1.15): value a device online, then the ERP buy-back process inspects, pays and stocks it. */
export default async function TradeInPage() {
  const session = await getSession();
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: "Trade-in", href: "/trade-in" }]} />
      <div className="split-hero" style={{ marginTop: 8 }}>
        <div className="split-copy">
          <p className="eyebrow">Trade-in</p>
          <h1 className="t-display">Your old laptop is worth something.</h1>
          <p className="hero-sub">Tell us about it and get an offer in a minute. A technician confirms it when you bring it in; take Deed store credit (+10%) or M-Pesa.</p>
          <ul className="promises">
            <li>
              <Icon name="screwdriver-wrench" />
              <span>
                <strong>Honest inspection.</strong> If it&apos;s as described, the offer stands; if not, we explain the new price and you can say no.
              </span>
            </li>
            <li>
              <Icon name="shield-halved" />
              <span>
                <strong>Your data is wiped.</strong> Every trade-in is wiped before it&apos;s refurbished.
              </span>
            </li>
          </ul>
        </div>
        <div className="card" style={{ padding: 24 }}>
          {session ? (
            <TradeInFlow />
          ) : (
            <div className="stack-4">
              <h2 className="t-h2">Get an offer</h2>
              <p className="t-body2">Sign in with your phone to value your device and add photos. It takes about a minute.</p>
              <Link href="/sign-in?next=/trade-in" className="btn btn-secondary btn-lg btn-block">
                Sign in to start
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
