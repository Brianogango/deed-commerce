import Link from "next/link";

import { site } from "@/lib/site";
import { redirect } from "next/navigation";

import { SignInForm } from "@/components/business/AuthForms";
import { safeNext } from "@/lib/auth/request";
import { getBizSession } from "@/lib/business/session";
import { SignInAside } from "@/components/business/RegisterAside";

/** Business users sign in with a work email and password (§9). */
export default async function BizSignIn({ searchParams }: PageProps<"/b/sign-in">) {
  const sp = await searchParams;
  const next = safeNext(sp.next, "/b");
  if (await getBizSession()) redirect(next);
  return (
    <div className="reg-layout">
      <SignInAside />
      <div className="reg-card stack-3">
        <h2 className="t-h2">Sign in to Deed Business</h2>
        {sp.locked ? (
          <p className="notice notice-warning" role="alert">
            Too many wrong authenticator or backup codes. This account is locked for 15 minutes. If it wasn&apos;t you, change your password once you&apos;re back in and tell your administrator.
          </p>
        ) : null}
        <SignInForm next={next} />
        <p className="t-small t-muted">
          New here? <Link href="/b/register">Register your organisation</Link>. Shopping for yourself? That is a separate, personal account: <a href={`${site.url}/sign-in`}>sign in on the store</a>.
        </p>
      </div>
    </div>
  );
}
