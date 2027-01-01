import { redirect } from "next/navigation";
import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Link from "@/components/StoreLink";

import { ApplyForm } from "@/components/agent/ApplyForm";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { myApplication } from "@/lib/agent-apply";
import { getAgentForCustomer } from "@/lib/agents";
import { getSession, hasPhone, type PhoneCustomer } from "@/lib/auth/session";
import { isMockMode } from "@/lib/erp/client";
import { SHOP_TYPES } from "@/lib/erp/agent-applications";
import { formatDate, formatWeekdayTime } from "@/lib/format";
import { whatsappLink } from "@/lib/site";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { nationalPhone } from "@/lib/phone";

import { mockAdvanceApplicationAction } from "./actions";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Become a Deed Xpress agent",
    description: "Run a Deed Xpress point from your shop: hold Deed parcels for customers and sell from the Deed catalogue. KES 100 per collection plus 1.5% of each sale, paid to your verified M-Pesa number.",
    crumbXpress: "Deed Xpress",
    crumb: "Become an agent",
    h1: "Become a Deed Xpress agent.",
    heroTitle: "Your shop, now a Deed Xpress point.",
    sub: "Hold Deed parcels for customers and sell from the Deed catalogue. You earn on every collection and every sale, paid weekly to your verified M-Pesa number.",
    applyNow: "Apply now",
    proof: ["Paid weekly to M-Pesa", "You never handle Deed's money", "Training and starter kit included", "Apply in about 10 minutes"],
    stats: [
      { big: "KES 100", small: "per parcel collected" },
      { big: "1.5%", small: "of every sale" },
      { big: "Weekly", small: "M-Pesa payouts" },
    ],
    chipTitle: "Parcel checked in",
    chipText: "Ready for the customer to collect",
    example: "An example week",
    exampleRows: [
      { what: "40 parcels collected", rate: "× KES 100", amount: "KES 4,000" },
      { what: "KES 150,000 in sales", rate: "× 1.5%", amount: "KES 2,250" },
    ],
    exampleTotal: "Paid to your M-Pesa",
    exampleTotalValue: "KES 6,250",
    exampleNote: "Example only. What you earn depends on your parcels and sales.",
    whyEyebrow: "Why shops join",
    whyTitle: "Extra income from the shop you already run.",
    perks: [
      { icon: "users", title: "More people through your door", text: "Customers come to your shop to collect their Deed orders, so more people see what you sell." },
      { icon: "wallet", title: "Earn on every parcel and sale", text: "KES 100 for each parcel collected and 1.5% of everything you sell from the Deed catalogue." },
      { icon: "shield-halved", title: "No cash risk", text: "Customers pay Deed, not you. You never hold or hand over Deed's money." },
      { icon: "box-open", title: "Everything to get started", text: "A short course in the agent app, then your stand, signage and scanner." },
    ],
    howEyebrow: "How joining works",
    howTitle: "From application to your first parcel.",
    applyStep: "Apply online",
    stepN: (n: number) => `Step ${n}`,
    applyEyebrow: "Apply",
    applyTitle: "Ready to start?",
    earn: [
      { big: "KES 100", small: "for every parcel collected" },
      { big: "1.5%", small: "of every sale you make" },
      { big: "Weekly", small: "paid to your M-Pesa" },
    ],
    needTitle: "What you'll need",
    needs: ["A shop with regular hours", "Your national ID", "Your KRA PIN certificate", "Your business permit"],
    time: "Applying takes about 10 minutes.",
    chat: "Questions first? Chat with us on WhatsApp",
    chatMsg: "Hi Deed, I'd like to know more about becoming a Deed Xpress agent.",
    signIn: "Sign in with your phone to apply",
    startTitle: "Start your application",
    formSteps: ["Sign in", "Your shop", "About you", "Documents"],
    signInText: "Sign in with your phone number, then fill in your shop details and upload your documents.",
    already: "You're already a Deed Xpress agent.",
    openApp: "Open the agent app ›",
    received: (n: string) => `Application ${n} received.`,
    sentNote: "We've sent you an SMS with your application number.",
    steps: { submitted: "Submitted", documents: "Documents checked", visit: "Shop visit", training: "Training and starter kit" },
    within2: "within 2 working days",
    weCall: "we call to book",
    visitOn: (d: string) => `booked for ${d}`,
    trainingNote: "a short course in the agent app, then your stand, signage and scanner",
    approved: "Approved. Welcome to Deed Xpress.",
    declined: "We couldn't approve this application.",
    reapply: "You can apply again once the reason is sorted.",
    questions: "Questions? Call or WhatsApp us.",
  },
  sw: {
    title: "Kuwa wakala wa Deed Xpress",
    description: "Endesha kituo cha Deed Xpress kutoka duka lako: hifadhi vifurushi vya Deed kwa wateja na uuze kutoka katalogi ya Deed. KES 100 kwa kila uchukuaji pamoja na 1.5% ya kila mauzo, zinalipwa kwa namba yako ya M-Pesa iliyothibitishwa.",
    crumbXpress: "Deed Xpress",
    crumb: "Kuwa wakala",
    h1: "Kuwa wakala wa Deed Xpress.",
    heroTitle: "Duka lako, sasa kituo cha Deed Xpress.",
    sub: "Hifadhi vifurushi vya Deed kwa wateja na uuze kutoka katalogi ya Deed. Unapata kwa kila uchukuaji na kila mauzo, malipo kila wiki kwa namba yako ya M-Pesa iliyothibitishwa.",
    applyNow: "Omba sasa",
    proof: ["Malipo kila wiki kwa M-Pesa", "Hushiki pesa za Deed kamwe", "Mafunzo na vifaa vya kuanzia", "Omba kwa takriban dakika 10"],
    stats: [
      { big: "KES 100", small: "kwa kila kifurushi" },
      { big: "1.5%", small: "ya kila mauzo" },
      { big: "Kila wiki", small: "malipo kwa M-Pesa" },
    ],
    chipTitle: "Kifurushi kimepokelewa",
    chipText: "Tayari kwa mteja kuchukua",
    example: "Mfano wa wiki moja",
    exampleRows: [
      { what: "Vifurushi 40 vimechukuliwa", rate: "× KES 100", amount: "KES 4,000" },
      { what: "Mauzo ya KES 150,000", rate: "× 1.5%", amount: "KES 2,250" },
    ],
    exampleTotal: "Inalipwa kwa M-Pesa yako",
    exampleTotalValue: "KES 6,250",
    exampleNote: "Ni mfano tu. Unachopata kinategemea vifurushi na mauzo yako.",
    whyEyebrow: "Kwa nini maduka yanajiunga",
    whyTitle: "Kipato cha ziada kutoka duka unaloendesha tayari.",
    perks: [
      { icon: "users", title: "Watu wengi zaidi dukani", text: "Wateja wanakuja dukani kwako kuchukua oda zao za Deed, hivyo watu wengi zaidi wanaona unachouza." },
      { icon: "wallet", title: "Pata kwa kila kifurushi na mauzo", text: "KES 100 kwa kila kifurushi kinachochukuliwa na 1.5% ya kila unachouza kutoka katalogi ya Deed." },
      { icon: "shield-halved", title: "Hakuna hatari ya pesa taslimu", text: "Wateja wanalipa Deed, si wewe. Hushiki wala kukabidhi pesa za Deed." },
      { icon: "box-open", title: "Kila kitu cha kuanzia", text: "Kozi fupi kwenye programu ya wakala, kisha stendi, bango na skana." },
    ],
    howEyebrow: "Jinsi ya kujiunga",
    howTitle: "Kutoka maombi hadi kifurushi chako cha kwanza.",
    applyStep: "Omba mtandaoni",
    stepN: (n: number) => `Hatua ${n}`,
    applyEyebrow: "Omba",
    applyTitle: "Uko tayari kuanza?",
    earn: [
      { big: "KES 100", small: "kwa kila kifurushi kinachochukuliwa" },
      { big: "1.5%", small: "ya kila mauzo unayofanya" },
      { big: "Kila wiki", small: "malipo kwa M-Pesa yako" },
    ],
    needTitle: "Utahitaji",
    needs: ["Duka lenye saa za kawaida", "Kitambulisho chako cha taifa", "Cheti chako cha KRA PIN", "Kibali chako cha biashara"],
    time: "Kuomba kunachukua takriban dakika 10.",
    chat: "Una maswali kwanza? Ongea nasi kwenye WhatsApp",
    chatMsg: "Habari Deed, ningependa kujua zaidi kuhusu kuwa wakala wa Deed Xpress.",
    signIn: "Ingia kwa simu yako ili kuomba",
    startTitle: "Anza maombi yako",
    formSteps: ["Ingia", "Duka lako", "Kuhusu wewe", "Hati"],
    signInText: "Ingia kwa namba yako ya simu, kisha jaza maelezo ya duka lako na upakie hati zako.",
    already: "Tayari wewe ni wakala wa Deed Xpress.",
    openApp: "Fungua programu ya wakala ›",
    received: (n: string) => `Maombi ${n} yamepokelewa.`,
    sentNote: "Tumekutumia SMS yenye namba ya maombi yako.",
    steps: { submitted: "Yametumwa", documents: "Hati zimekaguliwa", visit: "Kutembelea duka", training: "Mafunzo na vifaa vya kuanzia" },
    within2: "ndani ya siku 2 za kazi",
    weCall: "tutakupigia kupanga",
    visitOn: (d: string) => `imepangwa ${d}`,
    trainingNote: "kozi fupi kwenye programu ya wakala, kisha stendi, bango na skana",
    approved: "Imeidhinishwa. Karibu Deed Xpress.",
    declined: "Hatukuweza kuidhinisha maombi haya.",
    reapply: "Unaweza kuomba tena sababu ikishatatuliwa.",
    questions: "Maswali? Tupigie simu au WhatsApp.",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/xpress/apply">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, description: T[lang].description, ...pageMeta(lang, "/xpress/apply") };
}

const STEP_ICONS = ["user-plus", "file-lines", "store", "graduation-cap"];

const ORDER = ["submitted", "documents_checked", "visit_booked", "training", "approved"];

/** Agent application (A5.1): shop, owner, documents; then its status as the ERP reviews it (A6.4). */
export default async function ApplyPage({ params, searchParams }: PageProps<"/[lang]/xpress/apply">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const sp = await searchParams;
  const signedIn = await getSession();
  // Agents work by phone (SMS, M-Pesa payouts): an email or Google account adds a number first.
  if (signedIn && !hasPhone(signedIn.customer)) redirect(`/account/security/phone?next=${encodeURIComponent("/xpress/apply")}`);
  const session = signedIn as (NonNullable<typeof signedIn> & { customer: PhoneCustomer }) | null;
  const agent = session ? await getAgentForCustomer(session.customer).catch(() => null) : null;
  const application = session && !agent?.approved ? await myApplication(session.customerId) : null;
  const status = application?.status;
  const mock = isMockMode() && process.env.SITE_ENV !== "production";
  const at = status ? ORDER.indexOf(status.state) : 0;
  const national = session ? nationalPhone(session.customer.phone) : "";
  const display = national ? `${national.slice(0, 4)} ${national.slice(4, 7)} ${national.slice(7)}` : "";

  const steps = [
    { name: t.steps.submitted, note: application ? formatDate(application.createdAt, lang) : "" },
    { name: t.steps.documents, note: t.within2 },
    { name: t.steps.visit, note: status?.visitAt ? t.visitOn(formatWeekdayTime(status.visitAt, lang)) : t.weCall },
    { name: t.steps.training, note: t.trainingNote },
  ];

  return (
    <div className="container">
      <Breadcrumbs items={[{ name: t.crumbXpress, href: "/xpress" }, { name: t.crumb, href: "/xpress/apply" }]} />

      <section className="lp-hero apply-hero" aria-labelledby="apply-title">
        <div className="apply-hero-main">
          <div className="lp-hero-copy">
            <p className="eyebrow">{t.h1.replace(/\.$/, "")}</p>
            <h1 className="lp-hero-title" id="apply-title">
              {t.heroTitle}
            </h1>
            <p className="lp-hero-sub">{t.sub}</p>
            <div className="lp-hero-actions">
              <a href="#apply" className="btn btn-light btn-lg">
                {t.applyNow} <Icon name="arrow-right" />
              </a>
              <a href={whatsappLink(t.chatMsg)} className="lp-hero-link" target="_blank" rel="noopener noreferrer">
                {t.chat}
              </a>
            </div>
            <dl className="apply-hero-stats">
              {t.stats.map((st) => (
                <div key={st.big}>
                  <dt>{st.small}</dt>
                  <dd>{st.big}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="apply-visual">
            <div className="apply-chip" aria-hidden="true">
              <span className="apply-chip-icon">
                <Icon name="box-open" />
              </span>
              <span>
                <strong>{t.chipTitle}</strong>
                <span>{t.chipText}</span>
              </span>
            </div>
          <div className="apply-payout" aria-label={t.example}>
            <p className="apply-payout-head">
              <Icon name="wallet" /> {t.example}
            </p>
            <dl>
              {t.exampleRows.map(({ what, rate, amount }) => (
                <div key={what}>
                  <dt>
                    {what} <span>{rate}</span>
                  </dt>
                  <dd>{amount}</dd>
                </div>
              ))}
              <div className="apply-payout-total">
                <dt>{t.exampleTotal}</dt>
                <dd>{t.exampleTotalValue}</dd>
              </div>
            </dl>
            <p className="apply-payout-note">{t.exampleNote}</p>
          </div>
          </div>
        </div>
        <ul className="lp-proof">
          {t.proof.map((p) => (
            <li key={p}>
              <Icon name="circle-check" />
              {p}
            </li>
          ))}
        </ul>
      </section>

      <section className="section" aria-labelledby="apply-why">
        <div className="lp-head">
          <p className="eyebrow">{t.whyEyebrow}</p>
          <h2 className="t-h2" id="apply-why">
            {t.whyTitle}
          </h2>
        </div>
        <ul className="apply-perks">
          {t.perks.map(({ icon, title, text }) => (
            <li key={title}>
              <span className="apply-perk-icon" aria-hidden="true">
                <Icon name={icon} />
              </span>
              <strong>{title}</strong>
              <span>{text}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="section apply-band" aria-labelledby="apply-how">
        <div className="lp-head">
          <p className="eyebrow">{t.howEyebrow}</p>
          <h2 className="t-h2" id="apply-how">
            {t.howTitle}
          </h2>
        </div>
        <ol className="apply-journey">
          {steps.map((st, i) => (
            <li key={st.name}>
              <span className="apply-journey-top">
                <span className="apply-journey-icon" aria-hidden="true">
                  <Icon name={STEP_ICONS[i] ?? "check"} />
                </span>
                <span className="apply-journey-n">{t.stepN(i + 1)}</span>
              </span>
              <strong>{i === 0 ? t.applyStep : st.name}</strong>
              <span>{i === 0 ? t.time : `${st.note.charAt(0).toUpperCase()}${st.note.slice(1)}.`}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="section apply-layout" id="apply" aria-labelledby="apply-ready">
        <div className="split-copy">
          <p className="eyebrow">{t.applyEyebrow}</p>
          <h2 className="t-h2" id="apply-ready">
            {t.applyTitle}
          </h2>
          <div className="apply-needs">
            <h3 className="t-h3">{t.needTitle}</h3>
            <ul>
              {t.needs.map((n) => (
                <li key={n}>
                  <Icon name="check" />
                  {n}
                </li>
              ))}
            </ul>
          </div>
          <a href={whatsappLink(t.chatMsg)} className="apply-chat text-link" target="_blank" rel="noopener noreferrer">
            <Icon name="whatsapp" />
            {t.chat}
          </a>
        </div>
        <div className={`card apply-card${session ? "" : " apply-invite"}`}>
          {!session ? (
            <div className="apply-invite-body">
              <p className="apply-invite-time">
                <Icon name="clock" /> {t.time}
              </p>
              <h3 className="apply-invite-title">{t.startTitle}</h3>
              <p className="apply-invite-text">{t.signInText}</p>
              <ol className="apply-invite-steps" aria-label={t.howEyebrow}>
                {t.formSteps.map((f, i) => (
                  <li key={f} style={{ "--i": i } as CSSProperties}>
                    <span>{i + 1}</span>
                    {f}
                  </li>
                ))}
              </ol>
              <Link href="/sign-in?next=/xpress/apply" className="btn btn-primary btn-lg btn-block apply-invite-cta">
                {t.signIn} <Icon name="arrow-right" />
              </Link>
            </div>
          ) : agent?.approved ? (
            <div className="stack-3">
              <p className="notice notice-success">
                <Icon name="check" />
                <span>{t.already}</span>
              </p>
              <Link href="/xpress/app" className="text-link">
                {t.openApp}
              </Link>
            </div>
          ) : application && status?.state !== "declined" ? (
            <div className="stack-3">
              <h2 className="t-h2">{status?.state === "approved" ? t.approved : t.received(application.number)}</h2>
              {sp.sent ? <p className="t-small t-muted">{t.sentNote}</p> : null}
              <ol className="status-steps">
                {steps.map((s, i) => {
                  // A state names the step just finished: "documents_checked" means the shop visit is next.
                  const done = i <= at || status?.state === "approved";
                  return (
                    <li key={s.name} className={done ? "is-done" : i === at + 1 ? "is-now" : ""}>
                      <span className="status-dot">{done ? <Icon name="check" /> : i + 1}</span>
                      <span>
                        <strong>{s.name}</strong>
                        <span className="t-small t-muted">{s.note}</span>
                      </span>
                    </li>
                  );
                })}
              </ol>
              {status?.state === "approved" ? (
                <Link href="/xpress/app" className="btn btn-outline">
                  {t.openApp}
                </Link>
              ) : null}
              <p className="t-small t-muted">{t.questions}</p>
              {mock && status && status.state !== "approved" ? (
                <form action={mockAdvanceApplicationAction} className="dev-panel" role="note">
                  <strong>Test site: play the Xpress manager (mock ERP)</strong>
                  <button type="submit" className="chip chip-sm">
                    Move the application on
                  </button>
                </form>
              ) : null}
            </div>
          ) : (
            <>
              {status?.state === "declined" ? (
                <p className="notice notice-warning">
                  {t.declined} {status.note ?? ""} {t.reapply}
                </p>
              ) : null}
              <ApplyForm phone={session.customer.phone} phoneDisplay={display} types={SHOP_TYPES} />
            </>
          )}
        </div>
      </section>
    </div>
  );
}
