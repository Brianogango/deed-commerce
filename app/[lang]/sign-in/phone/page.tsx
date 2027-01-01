import type { Metadata } from "next";
import Link from "@/components/StoreLink";
import { redirect } from "next/navigation";

import { PhoneForm } from "@/components/auth/PhoneForm";
import { safeNext } from "@/lib/auth/request";
import { getSession } from "@/lib/auth/session";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/[lang]/sign-in/phone">): Promise<Metadata> {
  const { lang, t } = await pageLang(params);
  return { title: t.auth.phoneTitle, ...pageMeta(lang, "/sign-in/phone"), robots: { index: false } };
}

/** Accounts made with a phone number (and Deed Xpress agents) sign in with an SMS code (A2.1, §9). */
export default async function PhoneSignInPage({ params, searchParams }: PageProps<"/[lang]/sign-in/phone">) {
  const { t: d } = await pageLang(params);
  const t = d.auth;
  const next = safeNext((await searchParams).next);
  if (await getSession()) redirect(next);
  return (
    <div className="container">
      <div className="auth-card">
        <Link href={`/sign-in?next=${encodeURIComponent(next)}`} className="back-link" style={{ marginTop: 0 }}>
          {t.usePhone}
        </Link>
        <h1 className="t-h2">{t.phoneTitle}</h1>
        <p className="t-small t-muted">{t.phoneSub}</p>
        <PhoneForm next={next} t={{ phone: t.phone, sending: t.sending, sendCode: t.sendCode }} />
      </div>
    </div>
  );
}
