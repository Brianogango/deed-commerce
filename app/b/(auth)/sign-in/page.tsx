import Link from "next/link";
import { redirect } from "next/navigation";

import { SignInForm } from "@/components/business/AuthForms";
import { safeNext } from "@/lib/auth/request";
import { getBizSession } from "@/lib/business/session";

/** Business users sign in with a work email and password (§9). */
export default async function BizSignIn({ searchParams }: PageProps<"/b/sign-in">) {
  const next = safeNext((await searchParams).next, "/b");
  if (await getBizSession()) redirect(next);
  return (
    <div className="auth-card">
      <h1 className="t-h2">Sign in to Deed Business</h1>
      <SignInForm next={next} />
      <p className="t-small t-muted">
        New here? <Link href="/b/register">Register your organisation</Link>. Shopping for yourself? <Link href="/sign-in">Sign in with your phone</Link>.
      </p>
    </div>
  );
}
