import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { WelcomeForm } from "@/components/auth/WelcomeForm";
import { isCheckout, safeNext } from "@/lib/auth/request";
import { getSession } from "@/lib/auth/session";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { fullName } from "@/lib/format";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/sign-in/welcome">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  return { title: t.auth.welcomeTitle, ...pageMeta(lang, "/sign-in/welcome"), robots: { index: false } };
}

export default async function WelcomePage({ params, searchParams }: PageProps<"/[lang]/sign-in/welcome">) {
  const { t: d } = await pageLang(params);
  const t = d.auth;
  const next = safeNext((await searchParams).next);
  const session = await getSession();
  if (!session) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  const c = session.customer;
  return (
    <div className="container">
      <div className={`auth-card${isCheckout(next) ? " auth-checkout" : ""}`}>
        {isCheckout(next) ? <p className="eyebrow">{t.checkoutStep}</p> : null}
        <h1 className="t-h2">{c.firstName ? t.welcomeBack(c.firstName) : t.welcome}</h1>
        <p className="t-small t-muted">{isCheckout(next) ? t.checkoutWelcomeSub : t.welcomeSub}</p>
        <WelcomeForm next={next} name={fullName(c)} email={c.email ?? undefined} t={{ name: t.name, emailOptional: t.emailOptional, forReceipts: t.forReceipts, saving: t.saving, continue: t.continue }} />
      </div>
    </div>
  );
}
