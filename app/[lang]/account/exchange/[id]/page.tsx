import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AccountHeader } from "@/components/AccountTabs";
import { MockExchange } from "@/components/exchange/MockExchange";
import { Icon } from "@/components/Icon";
import { accountScope } from "@/lib/account";
import { db } from "@/lib/db";
import { isMockMode } from "@/lib/erp/client";
import { refreshExchange } from "@/lib/exchanges";
import { formatKes } from "@/lib/format";
import { translateMessage } from "@/lib/i18n/messages";
import { pageLang } from "@/lib/i18n/request";
import { texts } from "@/lib/i18n/texts";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

const T = texts({
  en: {
    title: "Exchange",
    steps: ["Requested", "Approved", "Completed"],
    requested: "Requested. After-sales will check it and SMS you, usually within one business day.",
    approved: (old: string, pay: boolean) => `Approved. Bring the ${old} and charger${pay ? "; pay the difference when you collect" : ""}.`,
    done: (name: string) => `Done. Your new ${name} is yours and its warranty has started.`,
    didnt: "This exchange didn't go ahead.",
    heading: (n: string) => `Exchange ${n}`,
    progress: "Progress",
    swap: "Swap",
    difference: "Difference",
    payAtCollection: (a: string) => `${a} · M-Pesa at collection`,
    creditToYou: (a: string) => `${a} · Deed credit to you`,
    none: "None",
    oldWarranty: "Old warranty",
    endedAtHandover: "ended at hand-over",
    endsAtHandover: "ends at hand-over",
    newWarranty: "New warranty",
    fromHandover: (m: number, by: string) => `${m} months from hand-over · ${by}`,
    by: { deed: "Deed", manufacturer: "manufacturer", partner: "partner" },
    all: "All exchanges",
  },
  sw: {
    title: "Kubadilisha",
    steps: ["Imeombwa", "Imeidhinishwa", "Imekamilika"],
    requested: "Imeombwa. Timu ya huduma baada ya mauzo itaikagua na kukutumia SMS, kwa kawaida ndani ya siku moja ya kazi.",
    approved: (old: string, pay: boolean) => `Imeidhinishwa. Leta ${old} pamoja na chaja${pay ? "; lipa tofauti unapochukua" : ""}.`,
    done: (name: string) => `Imekamilika. ${name} yako mpya ni yako na dhamana yake imeanza.`,
    didnt: "Ubadilishaji huu haukufanyika.",
    heading: (n: string) => `Ubadilishaji ${n}`,
    progress: "Hatua",
    swap: "Badilisha",
    difference: "Tofauti",
    payAtCollection: (a: string) => `${a} · M-Pesa unapochukua`,
    creditToYou: (a: string) => `${a} · salio la Deed kwako`,
    none: "Hakuna",
    oldWarranty: "Dhamana ya zamani",
    endedAtHandover: "iliisha wakati wa kukabidhi",
    endsAtHandover: "inaisha wakati wa kukabidhi",
    newWarranty: "Dhamana mpya",
    fromHandover: (m: number, by: string) => `Miezi ${m} tangu kukabidhiwa · ${by}`,
    by: { deed: "Deed", manufacturer: "mtengenezaji", partner: "mshirika" },
    all: "Ubadilishaji wote",
  },
});

export async function generateMetadata({ params }: PageProps<"/[lang]/account/exchange/[id]">): Promise<Metadata> {
  const { lang } = await pageLang(params);
  return { title: T[lang].title, robots: { index: false } };
}

/** Exchange status (A3.12): states mirror the ERP client exchange. */
export default async function ExchangeDetail({ params }: PageProps<"/[lang]/account/exchange/[id]">) {
  const { id } = await params;
  const { lang } = await pageLang(params);
  const t = T[lang];
  const STEPS = t.steps;
  const { session, orderWhere } = await accountScope(`/account/exchange/${id}`);
  const own = await db.exchangeRequest.findFirst({ where: { id, customerId: session.customerId, order: orderWhere } });
  if (!own) notFound();
  const x = (await refreshExchange(id))!;
  const at = x.state === "completed" ? 2 : x.state === "approved" ? 1 : 0;
  const oldShort = x.oldName.split(" · ")[0]!.split(" ").slice(-1)[0];
  const ended = x.state === "declined" || x.state === "cancelled";
  const message =
    x.state === "requested"
      ? t.requested
      : x.state === "approved"
        ? t.approved(oldShort ?? "", x.difference > 0)
        : x.state === "completed"
          ? t.done(x.newName.split(" · ")[0] ?? "")
          : (translateMessage(x.note ?? undefined, lang) ?? t.didnt);
  return (
    <div className="container">
      <AccountHeader name={session.customer.firstName} since={session.customer.createdAt} current="/account/devices" />
      <div className="card" style={{ maxWidth: 640, padding: 24 }}>
        <h2 className="t-h2">{t.heading(x.number)}</h2>
        {ended ? null : (
          <ol className="mini-steps" aria-label={t.progress}>
            {STEPS.map((s, i) => (
              <li key={s} className={i < at || (i === at && i === STEPS.length - 1) ? "is-done" : i === at ? "is-now" : ""}>
                <span>{i < at || (i === at && i === STEPS.length - 1) ? <Icon name="check" /> : i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
        )}
        <p className={`notice ${ended ? "notice-error" : x.state === "completed" ? "notice-success" : "notice-info"}`}>
          <Icon name={ended ? "xmark" : "check"} />
          <span>{message}</span>
        </p>
        <dl className="outcome-rows card" style={{ marginTop: 16 }}>
          <div>
            <dt>{t.swap}</dt>
            <dd>
              {x.oldName} → {x.newName}
            </dd>
          </div>
          <div>
            <dt>{t.difference}</dt>
            <dd>{x.difference > 0 ? t.payAtCollection(formatKes(x.difference)) : x.difference < 0 ? t.creditToYou(formatKes(-x.difference)) : t.none}</dd>
          </div>
          <div>
            <dt>{t.oldWarranty}</dt>
            <dd>{x.state === "completed" ? t.endedAtHandover : t.endsAtHandover}</dd>
          </div>
          <div>
            <dt>{t.newWarranty}</dt>
            <dd>
              {t.fromHandover(x.newWarrantyMonths, x.newWarrantyBy === "deed" ? t.by.deed : x.newWarrantyBy === "manufacturer" ? t.by.manufacturer : t.by.partner)}
            </dd>
          </div>
        </dl>
        <p className="t-small t-muted" style={{ marginTop: 12 }}>
          <Link href="/account/exchange">{t.all}</Link>
        </p>
        {isMockMode() && process.env.SITE_ENV !== "production" && (x.state === "requested" || x.state === "approved") ? <MockExchange id={x.id} state={x.state} /> : null}
      </div>
    </div>
  );
}
