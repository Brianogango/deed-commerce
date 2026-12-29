import type { Metadata } from "next";
import { SubmitButton } from "@/components/SubmitButton";

import { VerifyForm } from "@/components/auth/VerifyForm";
import { safeNext } from "@/lib/auth/request";
import { requireSession } from "@/lib/auth/session";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

import { continueWithoutHistory } from "../actions";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "One more check",
    welcomeBack: (n: string) => `Welcome back, ${n}`,
    welcome: "Welcome back",
    text: "It's been a while since this number was used with Deed. Phone numbers are sometimes passed on to someone new, so before we show addresses, orders or warranties, please confirm one thing.",
    without: "Shop without my history for now ›",
    newOwner: "New owner of this number? Shop as normal; Deed staff can move warranties to a new number after checking ID.",
  },
  sw: {
    title: "Ukaguzi mmoja zaidi",
    welcomeBack: (n: string) => `Karibu tena, ${n}`,
    welcome: "Karibu tena",
    text: "Imepita muda tangu namba hii itumike na Deed. Namba za simu wakati mwingine hupewa mtu mwingine, kwa hiyo kabla hatujaonyesha anwani, oda au dhamana, tafadhali thibitisha jambo moja.",
    without: "Nunua bila historia yangu kwa sasa ›",
    newOwner: "Wewe ni mmiliki mpya wa namba hii? Nunua kama kawaida; wafanyakazi wa Deed wanaweza kuhamisha dhamana kwenda namba mpya baada ya kukagua kitambulisho.",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/verify">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/**
 * Recycled phone numbers (§9). Safaricom reassigns inactive numbers, so after a
 * long gap we show only the first name until a second check passes.
 */
export default async function VerifyPage({ params, searchParams }: PageProps<"/[lang]/account/verify">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const next = safeNext((await searchParams).next);
  const session = await requireSession(`/account/verify?next=${encodeURIComponent(next)}`);
  return (
    <div className="container">
      <div className="auth-card">
        <h1 className="t-h2">{session.customer.firstName ? t.welcomeBack(session.customer.firstName) : t.welcome}</h1>
        <p className="t-small t-body2">
          {t.text}
        </p>
        <VerifyForm next={next} />
        <form action={continueWithoutHistory}>
          <input type="hidden" name="next" value={next} />
          <SubmitButton className="text-link link-plain">
            {t.without}
          </SubmitButton>
        </form>
        <p className="t-small t-muted">{t.newOwner}</p>
      </div>
    </div>
  );
}
