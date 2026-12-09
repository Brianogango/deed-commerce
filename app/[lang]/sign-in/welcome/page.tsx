import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { WelcomeForm } from "@/components/auth/WelcomeForm";
import { safeNext } from "@/lib/auth/request";
import { getSession } from "@/lib/auth/session";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { fullName } from "@/lib/format";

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
      <div className="auth-card">
        <h1 className="t-h2">{c.firstName ? t.welcomeBack(c.firstName) : t.welcome}</h1>
        <p className="t-small t-muted">{t.welcomeSub}</p>
        <WelcomeForm next={next} name={fullName(c)} email={c.email ?? undefined} t={{ name: t.name, emailOptional: t.emailOptional, forReceipts: t.forReceipts, saving: t.saving, continue: t.continue }} />
      </div>
    </div>
  );
}
