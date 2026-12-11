import type { Metadata } from "next";
import Link from "next/link";

import { ApplyForm } from "@/components/agent/ApplyForm";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { myApplication } from "@/lib/agent-apply";
import { getAgentByPhone } from "@/lib/agents";
import { getSession } from "@/lib/auth/session";
import { isMockMode } from "@/lib/erp/client";
import { SHOP_TYPES } from "@/lib/erp/agent-applications";
import { formatDate, formatWeekdayTime } from "@/lib/format";
import { whatsappLink } from "@/lib/site";
import { pageMeta } from "@/lib/i18n";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";
import { nationalPhone } from "@/lib/phone";

import { mockAdvanceApplicationAction } from "./actions";

const T = texts({
  en: {
    title: "Become a Deed Xpress agent",
    description: "Run a Deed Xpress point from your shop: hold Deed parcels for customers and sell from the Deed catalogue. KES 100 per collection plus 1.5% of each sale, paid to your verified M-Pesa number.",
    crumbXpress: "Deed Xpress",
    crumb: "Become an agent",
    h1: "Become a Deed Xpress agent.",
    sub: "Turn your shop into a Deed Xpress point. Hold Deed parcels for customers and sell from the Deed catalogue, with earnings paid weekly to your verified M-Pesa number. You never handle Deed's money.",
    howTitle: "How joining works",
    applyStep: "Apply online",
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
    sub: "Geuza duka lako kuwa kituo cha Deed Xpress. Hifadhi vifurushi vya Deed kwa wateja na uuze kutoka katalogi ya Deed, mapato yakilipwa kila wiki kwa namba yako ya M-Pesa iliyothibitishwa. Hushiki pesa za Deed kamwe.",
    howTitle: "Jinsi ya kujiunga",
    applyStep: "Omba mtandaoni",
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

const ORDER = ["submitted", "documents_checked", "visit_booked", "training", "approved"];

/** Agent application (A5.1): shop, owner, documents; then its status as the ERP reviews it (A6.4). */
export default async function ApplyPage({ params, searchParams }: PageProps<"/[lang]/xpress/apply">) {
  const { lang } = await pageLang(params);
  const t = T[lang];
  const sp = await searchParams;
  const session = await getSession();
  const agent = session ? await getAgentByPhone(session.customer.phone).catch(() => null) : null;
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
      <div className="apply-layout">
        <div className="split-copy">
          <p className="eyebrow">Deed Xpress</p>
          <h1 className="t-h1">{t.h1}</h1>
          <p className="hero-sub">{t.sub}</p>
          <ul className="apply-earn">
            {t.earn.map((e) => (
              <li key={e.big}>
                <strong>{e.big}</strong>
                <span>{e.small}</span>
              </li>
            ))}
          </ul>
          <div className="apply-needs">
            <h2 className="t-h3">{t.needTitle}</h2>
            <ul>
              {t.needs.map((n) => (
                <li key={n}>
                  <Icon name="check" />
                  {n}
                </li>
              ))}
            </ul>
            <p className="t-small t-muted">
              <Icon name="clock" /> {t.time}
            </p>
          </div>
          <a href={whatsappLink(t.chatMsg)} className="apply-chat text-link" target="_blank" rel="noopener noreferrer">
            <Icon name="whatsapp" />
            {t.chat}
          </a>
        </div>
        <div className="card apply-card">
          {!session ? (
            <div className="stack-3">
              <h2 className="t-h2">{t.howTitle}</h2>
              <ol className="status-steps">
                {steps.map((s, i) => (
                  <li key={s.name}>
                    <span className="status-dot">{i + 1}</span>
                    <span>
                      <strong>{i === 0 ? t.applyStep : s.name}</strong>
                      <span className="t-small t-muted">{i === 0 ? t.time : s.note}</span>
                    </span>
                  </li>
                ))}
              </ol>
              <Link href="/sign-in?next=/xpress/apply" className="btn btn-secondary btn-lg btn-block">
                {t.signIn}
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
                <Link href="/xpress/app" className="btn btn-secondary">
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
      </div>
    </div>
  );
}
