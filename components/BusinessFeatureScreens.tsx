import type { Lang } from "@/lib/i18n/config";

/**
 * Small, true-to-life views of four Deed Business portal screens, for the cards on /business.
 * They are drawn with the portal's own chips and colours and demo figures (no real customer),
 * so they show exactly what each card names and never go stale like a screenshot would.
 * Decorative: each card's title and text carry the meaning, so the art is aria-hidden.
 */

const L = {
  en: {
    waiting: "Waiting for you",
    approve: "Approve",
    second: "2nd approver",
    quote: "Quotation",
    ready: "Ready to accept",
    accept: "Accept quote",
    lpo: "attached",
    used: "used",
    of: "of",
    due: "Due in 9 days",
    overdue: "Overdue",
    paid: "Paid",
    pay: "Pay by M-Pesa",
    statement: "Statement",
    serial: "Serial",
    with: "With",
    covered: "Covered",
    ends: "Ends in 21 days",
    repair: "Book repair (2)",
  },
  sw: {
    waiting: "Zinakusubiri",
    approve: "Idhinisha",
    second: "Idhini ya 2",
    quote: "Nukuu ya bei",
    ready: "Tayari kukubaliwa",
    accept: "Kubali bei",
    lpo: "imeambatishwa",
    used: "imetumika",
    of: "kati ya",
    due: "Inadaiwa siku 9",
    overdue: "Imechelewa",
    paid: "Imelipwa",
    pay: "Lipa kwa M-Pesa",
    statement: "Taarifa",
    serial: "Namba",
    with: "Yuko na",
    covered: "Ina dhamana",
    ends: "Inaisha siku 21",
    repair: "Panga matengenezo (2)",
  },
} as const;

function Frame({ path, children }: { path: string; children: React.ReactNode }) {
  return (
    <span className="fs-frame" aria-hidden="true">
      <span className="fs-bar">
        <i />
        <i />
        <i />
        <span className="fs-url">deed.co.ke/b/{path}</span>
      </span>
      <span className="fs-body">{children}</span>
    </span>
  );
}

export function ApprovalsScreen({ lang }: { lang: Lang }) {
  const t = L[lang];
  return (
    <Frame path="approvals">
      <span className="fs-title">
        {t.waiting} <b className="fs-count">2</b>
      </span>
      {[
        ["12 × EliteBook 840", "KES 456,000 · Finance", true],
        ["4 × ThinkPad T14", "KES 168,000 · Sales", false],
      ].map(([what, meta, big]) => (
        <span className="fs-row" key={what as string}>
          <span className="fs-main">
            <b>{what}</b>
            <small>{meta}</small>
          </span>
          {big ? <span className="status-chip tone-warning fs-chip">{t.second}</span> : null}
          <span className="fs-btn">{t.approve}</span>
        </span>
      ))}
    </Frame>
  );
}

export function QuotesScreen({ lang }: { lang: Lang }) {
  const t = L[lang];
  return (
    <Frame path="quotations">
      <span className="fs-title">
        {t.quote} QUO-0142 <span className="status-chip tone-info fs-chip">{t.ready}</span>
      </span>
      <span className="fs-row">
        <span className="fs-main">
          <b>10 × Latitude 5420</b>
          <small>i5 · 16 GB · 512 GB</small>
        </span>
        <span className="fs-amt">KES 295,000</span>
      </span>
      <span className="fs-row">
        <span className="fs-main">
          <b>10 × Laptop bag</b>
        </span>
        <span className="fs-amt">KES 23,500</span>
      </span>
      <span className="fs-row fs-foot">
        <span className="fs-file">LPO-2291.pdf · {t.lpo}</span>
        <span className="fs-btn">{t.accept}</span>
      </span>
    </Frame>
  );
}

export function CreditScreen({ lang }: { lang: Lang }) {
  const t = L[lang];
  return (
    <Frame path="credit">
      <span className="fs-title">
        KES 620,000 <small className="fs-muted">{t.used} {t.of} 1,000,000</small>
      </span>
      <span className="fs-meter">
        <span style={{ width: "62%" }} />
      </span>
      {[
        ["INV-3108", "KES 412,000", "warning", t.due],
        ["INV-3051", "KES 208,000", "error", t.overdue],
      ].map(([ref, amt, tone, label]) => (
        <span className="fs-row" key={ref}>
          <span className="fs-main">
            <b>{ref}</b>
            <small>{amt}</small>
          </span>
          <span className={`status-chip tone-${tone} fs-chip`}>{label}</span>
        </span>
      ))}
      <span className="fs-row fs-foot">
        <span className="fs-file">{t.statement} · Dec 2026</span>
        <span className="fs-btn">{t.pay}</span>
      </span>
    </Frame>
  );
}

export function AssetsScreen({ lang }: { lang: Lang }) {
  const t = L[lang];
  return (
    <Frame path="devices">
      <span className="fs-row fs-head">
        <span className="fs-main">{t.serial}</span>
        <span className="fs-who">{t.with}</span>
        <span className="fs-chipcol" />
      </span>
      {[
        ["5CG1234XYZ", "J. Otieno", "success", t.covered],
        ["PF2A8KQ2", "M. Wanjiku", "warning", t.ends],
      ].map(([serial, who, tone, label]) => (
        <span className="fs-row" key={serial}>
          <span className="fs-main fs-mono">{serial}</span>
          <span className="fs-who">{who}</span>
          <span className={`status-chip tone-${tone} fs-chip`}>{label}</span>
        </span>
      ))}
      <span className="fs-row fs-foot">
        <span />
        <span className="fs-btn">{t.repair}</span>
      </span>
    </Frame>
  );
}
