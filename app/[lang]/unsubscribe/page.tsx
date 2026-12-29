import type { Metadata } from "next";
import { SubmitButton } from "@/components/SubmitButton";

import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

import { unsubscribeAction } from "./actions";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Stop store emails",
    withLink: "Press the button and we'll stop sending you Deed's offers and news by email. Order, repair and account messages still come.",
    withEmail: "Type the address you signed up with and we'll stop sending Deed's offers and news to it. Order, repair and account messages still come.",
    email: "Email address",
    button: "Unsubscribe",
    done: "Done. You won't get Deed's offers and news by email any more.",
    invalid: "That doesn't look like an email address. Check it and try again.",
    failed: "We couldn't do that just now. Please try again in a few minutes.",
  },
  sw: {
    title: "Acha barua pepe za duka",
    withLink: "Bonyeza kitufe na tutaacha kukutumia ofa na habari za Deed kwa barua pepe. Ujumbe wa oda, matengenezo na akaunti utaendelea kuja.",
    withEmail: "Andika barua pepe uliyojisajili nayo na tutaacha kuitumia ofa na habari za Deed. Ujumbe wa oda, matengenezo na akaunti utaendelea kuja.",
    email: "Barua pepe",
    button: "Jiondoe",
    done: "Imekamilika. Hutapata tena ofa na habari za Deed kwa barua pepe.",
    invalid: "Hiyo haionekani kuwa barua pepe. Iangalie ujaribu tena.",
    failed: "Hatukuweza kufanya hivyo sasa hivi. Tafadhali jaribu tena baada ya dakika chache.",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/unsubscribe">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/** Unsubscribe from store emails (A1.1): the link in every email carries ?t=; without it, the address is typed. */
export default async function UnsubscribePage({ params, searchParams }: PageProps<"/[lang]/unsubscribe">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const q = await searchParams;
  const token = typeof q.t === "string" ? q.t.slice(0, 64) : "";
  const result = q.r === "done" || q.r === "invalid" || q.r === "failed" ? q.r : null;

  return (
    <div className="container" style={{ maxWidth: 560, paddingBlock: 32 }}>
      <h1 className="t-h1">{t.title}</h1>
      {result === "done" ? (
        <p className="notice notice-success" role="status">{t.done}</p>
      ) : (
        <>
          {result && (
            <p className="notice notice-warning" role="alert">
              {t[result]}
            </p>
          )}
          <p>{token ? t.withLink : t.withEmail}</p>
          <form action={unsubscribeAction} className="stack-3" style={{ marginTop: 16 }}>
            <input type="hidden" name="lang" value={lang} />
            {token ? (
              <input type="hidden" name="t" value={token} />
            ) : (
              <div className="field">
                <label htmlFor="unsub-email">{t.email}</label>
                <input id="unsub-email" type="email" name="email" autoComplete="email" required maxLength={150} />
              </div>
            )}
            <SubmitButton className="btn btn-primary">
              {t.button}
            </SubmitButton>
          </form>
        </>
      )}
    </div>
  );
}
