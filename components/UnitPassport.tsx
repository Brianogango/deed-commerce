import type { UnitPassport as Passport } from "@/lib/erp/types";
import { formatLongDate, formatRuntime } from "@/lib/format";

import { dict } from "@/lib/i18n";
import { getRequestLang } from "@/lib/i18n/request";

import { Icon } from "./Icon";

/**
 * The unit passport (§14.4): grade, battery and storage health, checks passed
 * of total, cosmetic notes, tested date and technician, masked serial. It is
 * plain text on the page, so search engines and AI assistants can read it.
 */
export function UnitPassport({ passport }: { passport: Passport }) {
  const passed = passport.checks.filter((c) => c.passed).length;
  const lang = getRequestLang();
  const t = dict(lang).passport;
  const software = passport.software ? softwareLine(passport.software, t) : "";
  return (
    <section className="passport" id="passport" aria-labelledby="passport-title">
      <div className="passport-head">
        <div>
          <p className="eyebrow">{t.eyebrow}</p>
          <h2 className="t-display passport-title" id="passport-title">
            {t.title}
          </h2>
        </div>
        <span className="badge badge-grade-a">
          {t.passed(passed, passport.checks.length)}
        </span>
      </div>
      <div className="passport-body">
        <div className="passport-meters">
          <p className="t-body2">
            {t.record(passport.serialMasked, formatLongDate(passport.testedAt, lang), passport.technician, passport.grade)}
          </p>
          <Meter
            label={t.battery}
            value={passport.batteryHealthPct}
            detail={[`${passport.batteryHealthPct}%`, passport.batteryRuntimeMinutes ? formatRuntime(passport.batteryRuntimeMinutes, lang) : "", passport.batteryCycles != null ? t.cycles(passport.batteryCycles) : ""].filter(Boolean).join(" · ")}
          />
          {passport.storageHealthPct != null ? <Meter label={t.ssd} value={passport.storageHealthPct} detail={`${passport.storageHealthPct}%`} /> : null}
          {passport.cosmeticNotes || software || passport.inTheBox?.length ? (
            <dl className="passport-facts">
              {passport.cosmeticNotes ? (
                <div>
                  <dt>{t.case}</dt>
                  <dd>{passport.cosmeticNotes}</dd>
                </div>
              ) : null}
              {software ? (
                <div>
                  <dt>{t.software}</dt>
                  <dd>{software}</dd>
                </div>
              ) : null}
              {passport.inTheBox?.length ? (
                <div>
                  <dt>{t.inTheBox}</dt>
                  <dd>{passport.inTheBox.join(", ")}</dd>
                </div>
              ) : null}
            </dl>
          ) : null}
        </div>
        {passport.notApplicable?.length ? (
          <p className="t-small">{lang === "sw" ? "Haihusiki" : "Not applicable"} · {passport.notApplicable.join(", ")}</p>
        ) : null}
        <ul className="passport-checks">
          {passport.checks.map((c) => (
            <li key={c.name} className={c.passed ? "" : "failed"}>
              <Icon name={c.passed ? "check" : "xmark"} />
              {c.name}
              <span className="visually-hidden">{c.passed ? t.ok : t.notOk}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function softwareLine(sw: NonNullable<Passport["software"]>, t: ReturnType<typeof dict>["passport"]): string {
  const os = sw.os ? (sw.osActivated === true ? t.osActivated(sw.os) : sw.os) : "";
  return [os, sw.office === true ? t.office : ""].filter(Boolean).join(" · ");
}

function Meter({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <div className="meter">
      <div className="meter-row">
        <span>{label}</span>
        <strong>{detail}</strong>
      </div>
      <div className="meter-track" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
        <span style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      </div>
    </div>
  );
}
