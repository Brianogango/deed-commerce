import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { WelcomeForm } from "@/components/auth/WelcomeForm";
import { safeNext } from "@/lib/auth/request";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Welcome", robots: { index: false } };

export default async function WelcomePage({ searchParams }: PageProps<"/sign-in/welcome">) {
  const next = safeNext((await searchParams).next);
  const session = await getSession();
  if (!session) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  const c = session.customer;
  return (
    <div className="container">
      <div className="auth-card">
        <h1 className="t-h2">{c.firstName ? `Welcome back, ${c.firstName}` : "Welcome to Deed"}</h1>
        <p className="t-small t-muted">Your name goes on receipts and collection passes. We only email receipts if you add an address.</p>
        <WelcomeForm next={next} name={[c.firstName, c.lastName].filter(Boolean).join(" ")} email={c.email ?? undefined} />
      </div>
    </div>
  );
}
