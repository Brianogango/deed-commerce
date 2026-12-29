import type { Lang } from "@/lib/i18n/config";

/**
 * The art on /business's four feature cards: over each card's photo, one moment from the
 * Deed Business portal it names, drawn with demo figures (no real customer) so it stays sharp
 * and never goes stale like a screenshot. Decorative: the card's title and text carry the
 * meaning, so it is aria-hidden by the card.
 */

const L = {
  en: {
    approve: "Approve request",
    finance: "Finance",
    first: "Approved",
    you: "You",
    code: "Code sent to your phone",
    quote: "Quotation",
    total: "Total",
    accepted: "Accepted",
    lpo: "LPO attached",
    available: "available",
    limit: "Limit",
    used: "used",
    statement: "December statement",
    mpesa: "M-Pesa",
    bank: "Bank",
    order: "Order DB-2291",
    delivered: "Delivered Jun 2026",
    warranty: "Warranty",
    until: "to Jun 2027",
    devices: "devices",
  },
  sw: {
    approve: "Idhinisha ombi",
    finance: "Fedha",
    first: "Ameidhinisha",
    you: "Wewe",
    code: "Namba imetumwa kwa simu yako",
    quote: "Nukuu ya bei",
    total: "Jumla",
    accepted: "Imekubaliwa",
    lpo: "LPO imeambatishwa",
    available: "inapatikana",
    limit: "Kikomo",
    used: "imetumika",
    statement: "Taarifa ya Desemba",
    mpesa: "M-Pesa",
    bank: "Benki",
    order: "Oda DB-2291",
    delivered: "Ilifikishwa Juni 2026",
    warranty: "Dhamana",
    until: "hadi Juni 2027",
    devices: "vifaa",
  },
} as const;

const Tick = () => (
  <svg viewBox="0 0 12 12" className="fx-tick">
    <path d="M2.4 6.3l2.3 2.3 4.9-5.2" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export function ApprovalsScreen({ lang }: { lang: Lang }) {
  const t = L[lang];
  return (
    <span className="fx fx-approvals">
      <span className="fx-card fx-main">
        <span className="fx-kicker">{t.approve}</span>
        <span className="fx-big">KES 456,000</span>
        <span className="fx-sub">12 × EliteBook 840 · {t.finance}</span>
        <span className="fx-row">
          <span className="fx-chain">
            <span className="fx-avatar" style={{ background: "var(--navy)" }}>
              WM
              <span className="fx-badge">
                <Tick />
              </span>
            </span>
            <span className="fx-link" />
            <span className="fx-avatar is-now" style={{ background: "var(--cyan)", color: "var(--navy)" }}>
              {t.you.slice(0, 1)}
            </span>
          </span>
          <span className="fx-code">
            {["4", "8", "2", "", "", ""].map((d, i) => (
              <i key={i} className={d ? "is-filled" : i === 3 ? "is-caret" : ""}>
                {d}
              </i>
            ))}
          </span>
        </span>
        <small className="fx-note">
          {t.first}: WM · {t.code}
        </small>
      </span>
    </span>
  );
}

export function QuotesScreen({ lang }: { lang: Lang }) {
  const t = L[lang];
  return (
    <span className="fx fx-quotes">
      <span className="fx-card fx-paper fx-paper-back" />
      <span className="fx-card fx-paper">
        <span className="fx-paper-head">
          <b>deed</b>
          <span>
            {t.quote} <strong>QUO-0142</strong>
          </span>
        </span>
        <span className="fx-line">
          <span>10 × Latitude 5420</span>
          <span>295,000</span>
        </span>
        <span className="fx-line">
          <span>10 × Laptop bag</span>
          <span>23,500</span>
        </span>
        <span className="fx-line fx-line-total">
          <span>{t.total}</span>
          <span>KES 318,500</span>
        </span>
        <span className="fx-stamp">
          <Tick /> {t.accepted}
        </span>
      </span>
      <span className="fx-card fx-file">
        <span className="fx-pdf">PDF</span>
        <span>
          <b>LPO-2291</b>
          <small>{t.lpo}</small>
        </span>
      </span>
    </span>
  );
}

export function CreditScreen({ lang }: { lang: Lang }) {
  const t = L[lang];
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <span className="fx fx-credit">
      <span className="fx-card fx-main fx-gauge-card">
        <span className="fx-gauge-wrap">
          <svg viewBox="0 0 76 76" className="fx-gauge">
            <circle cx="38" cy="38" r={r} className="fx-gauge-track" />
            <circle cx="38" cy="38" r={r} className="fx-gauge-used" strokeDasharray={`${c * 0.62} ${c}`} transform="rotate(-90 38 38)" />
          </svg>
          <span className="fx-gauge-mid">
            <b>62%</b>
            <small>{t.used}</small>
          </span>
        </span>
        <span className="fx-gauge-text">
          <span className="fx-big">KES 380,000</span>
          <span className="fx-sub">{t.available}</span>
          <span className="fx-sub fx-faint">{t.limit} KES 1,000,000</span>
        </span>
      </span>
      <span className="fx-card fx-pay">
        <small>{t.statement}</small>
        <span className="fx-pay-ways">
          <span className="fx-pill is-mpesa">{t.mpesa}</span>
          <span className="fx-pill">{t.bank}</span>
        </span>
      </span>
    </span>
  );
}

export function AssetsScreen({ lang }: { lang: Lang }) {
  const t = L[lang];
  return (
    <span className="fx fx-assets">
      <span className="fx-card fx-stack fx-stack-2" />
      <span className="fx-card fx-stack fx-stack-1" />
      <span className="fx-card fx-main fx-device">
        <span className="fx-device-top">
          <svg viewBox="0 0 32 22" className="fx-laptop">
            <rect x="5" y="2" width="22" height="14" rx="1.6" fill="currentColor" fillOpacity=".15" stroke="currentColor" strokeWidth="1.6" />
            <path d="M2 18.5h28l-2 2H4z" fill="currentColor" />
          </svg>
          <span className="fx-col">
            <b>EliteBook 840 G8</b>
            <small className="fx-mono">5CG1234XYZ</small>
          </span>
        </span>
        <span className="fx-holder">
          {/* The order it came on, not a person: who uses a machine is the company's own business. */}
          <span className="fx-avatar fx-avatar-sm" style={{ background: "#006e9c" }}>
            <Tick />
          </span>
          <span className="fx-col">
            <b>{t.order}</b>
            <small>{t.delivered}</small>
          </span>
        </span>
        <span className="fx-warranty">
          <span className="fx-warranty-label">
            <span>{t.warranty}</span>
            <span>{t.until}</span>
          </span>
          <span className="fx-bar">
            <span style={{ width: "72%" }} />
          </span>
        </span>
      </span>
      <span className="fx-count">
        48 <small>{t.devices}</small>
      </span>
    </span>
  );
}
