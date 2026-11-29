import type { UnitPassport as Passport } from "@/lib/erp/types";
import { formatLongDate, formatRuntime } from "@/lib/format";

import { Icon } from "./Icon";

/**
 * The unit passport (§14.4): grade, battery and storage health, checks passed
 * of total, cosmetic notes, tested date and technician, masked serial. It is
 * plain text on the page, so search engines and AI assistants can read it.
 */
export function UnitPassport({ passport }: { passport: Passport }) {
  const passed = passport.checks.filter((c) => c.passed).length;
  return (
    <section className="passport" aria-labelledby="passport-title">
      <div className="passport-head">
        <div>
          <p className="eyebrow">Unit passport</p>
          <h2 className="t-display passport-title" id="passport-title">
            What we found when we tested it.
          </h2>
        </div>
        <span className="badge badge-grade-a">
          {passed} of {passport.checks.length} passed
        </span>
      </div>
      <div className="passport-body">
        <div className="passport-meters">
          <p className="t-body2">
            From the Deed workshop record for serial {passport.serialMasked}. Tested {formatLongDate(passport.testedAt)} by {passport.technician}. Grade {passport.grade}.
          </p>
          <Meter label="Battery health" value={passport.batteryHealthPct} detail={passport.batteryRuntimeMinutes ? `${passport.batteryHealthPct}% · ${formatRuntime(passport.batteryRuntimeMinutes)}` : `${passport.batteryHealthPct}%`} />
          <Meter label="SSD health" value={passport.storageHealthPct} detail={`${passport.storageHealthPct}%`} />
          {passport.cosmeticNotes ? (
            <div className="meter">
              <div className="meter-row">
                <span>Case</span>
                <strong>{passport.cosmeticNotes}</strong>
              </div>
            </div>
          ) : null}
        </div>
        <ul className="passport-checks">
          {passport.checks.map((c) => (
            <li key={c.name} className={c.passed ? "" : "failed"}>
              <Icon name={c.passed ? "check" : "xmark"} />
              {c.name}
              <span className="visually-hidden">{c.passed ? ": passed" : ": not passed"}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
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
