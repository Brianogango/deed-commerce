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
    sub: "Hold Deed parcels for customers and sell from the Deed catalogue. You earn KES 100 per collection plus 1.5% of each sale, paid weekly to your verified M-Pesa number. You never handle Deed's money.",
    need: "You'll need: a shop with regular hours, your national ID, your KRA PIN certificate and business permit. It takes about 10 minutes.",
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
    sub: "Hifadhi vifurushi vya Deed kwa wateja na uuze kutoka katalogi ya Deed. Unapata KES 100 kwa kila uchukuaji pamoja na 1.5% ya kila mauzo, zinalipwa kila wiki kwa namba yako ya M-Pesa iliyothibitishwa. Hushiki pesa za Deed kamwe.",
    need: "Utahitaji: duka lenye saa za kawaida, kitambulisho chako cha taifa, cheti cha KRA PIN na kibali cha biashara. Inachukua takriban dakika 10.",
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
          <p className="t-small t-muted">{t.need}</p>
        </div>
        <div className="card apply-card">
          {!session ? (
            <Link href="/sign-in?next=/xpress/apply" className="btn btn-secondary btn-lg btn-block">
              {t.signIn}
            </Link>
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
