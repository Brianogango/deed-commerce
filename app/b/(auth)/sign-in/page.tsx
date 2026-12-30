import Link from "next/link";

import { site } from "@/lib/site";
import { redirect } from "next/navigation";

import { SignInForm } from "@/components/business/AuthForms";
import { safeNext } from "@/lib/auth/request";
import { IDLE_MINUTES } from "@/lib/business/idle";
import { getBizSession } from "@/lib/business/session";
import { SignInAside } from "@/components/business/RegisterAside";

/** Business users sign in with a work email and password (§9). */
export default async function BizSignIn({ searchParams }: PageProps<"/b/sign-in">) {
  const params = await searchParams;
  const next = safeNext(params.next, "/b");
  if (await getBizSession()) redirect(next);
  // Sent here by the idle sign-out (components/business/IdleGuard.tsx).
  const idle = params.reason === "idle";
  return (
    <div className="reg-layout">
      <SignInAside />
      <div className="reg-card stack-3">
        <h2 className="t-h2">Sign in to Deed Business</h2>
        {idle && (
          <p className="notice notice-info" role="status">
            You were signed out after {IDLE_MINUTES} minutes without activity, to keep your company&apos;s account safe. Sign in to carry on where you were.
          </p>
        )}
        <SignInForm next={next} />
        <p className="t-small t-muted">
          New here? <Link href="/b/register">Register your organisation</Link>. Shopping for yourself? That is a separate, personal account: <a href={`${site.url}/sign-in`}>sign in on the store</a>.
        </p>
      </div>
    </div>
  );
}
