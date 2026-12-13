"use client";

import { type ReactNode, useActionState, useRef, useState, useTransition } from "react";

import Link from "next/link";

import { OtpBoxes } from "@/components/auth/OtpBoxes";

import { acceptInvite, confirmRegistration, type LookupResult, lookupCompanyAction, confirmTotpSetup, renewBackupCodes, verifyBackupCode, forgotPassword, type FormState, registerOrganisation, resetPasswordWithCode, resetPasswordWithLink, signInBusiness, verifySecondFactor } from "@/app/b/auth-actions";

function Err({ s }: { s: FormState }) {
  return s.error ? (
    <p className="notice notice-error" role="alert">
      {s.error}
    </p>
  ) : null;
}

const POSITIONS = ["Managing Director", "Finance head", "Department head", "Procurement", "ICT manager", "Administrator"];

/**
 * Where the person is in registering: company, you, confirm phone. Finished
 * steps are links back (a button calling `onGo` in the form, a link on the
 * phone page), so details already filled in can be changed.
 */
export function RegisterSteps({ at, onGo, hrefs }: { at: 1 | 2 | 3; onGo?: (step: 1 | 2) => void; hrefs?: [string, string] }) {
  const steps = ["Your company", "About you", "Confirm your phone"];
  return (
    <ol className="reg-steps" aria-label={`Step ${at} of 3`}>
      {steps.map((label, i) => {
        const n = (i + 1) as 1 | 2 | 3;
        const inner = (
          <>
            <span className="reg-step-dot" aria-hidden="true">
              {n < at ? "✓" : n}
            </span>
            <span className="reg-step-label">{label}</span>
          </>
        );
        const back = n < at && n !== 3;
        return (
          <li key={label} className={n < at ? "is-done" : n === at ? "is-now" : ""} aria-current={n === at ? "step" : undefined}>
            {back && onGo ? (
              <button type="button" className="reg-step-go" onClick={() => onGo(n as 1 | 2)} aria-label={`Back to ${label.toLowerCase()}`}>
                {inner}
              </button>
            ) : back && hrefs ? (
              <Link className="reg-step-go" href={hrefs[n - 1] as string} aria-label={`Back to ${label.toLowerCase()}`}>
                {inner}
              </Link>
            ) : (
              inner
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** "← Back" above a registration step. */
export function RegBack({ onClick, href }: { onClick?: () => void; href?: string }) {
  const label = (
    <>
      <span aria-hidden="true">←</span> Back
    </>
  );
  return href ? (
    <Link href={href} className="reg-back">
      {label}
    </Link>
  ) : (
    <button type="button" className="reg-back" onClick={onClick}>
      {label}
    </button>
  );
}

/**
 * Register your organisation (A1.14), in steps. The company is looked up by its KRA PIN first:
 * a company Deed already knows is linked to its records in the ERP instead of starting from blank.
 */
export function RegisterForm({ initial, startAt }: { initial?: Record<string, string>; startAt?: 1 | 2 }) {
  const [s, action, pending] = useActionState<FormState, FormData>(registerOrganisation, initial ? { values: initial } : {});
  const v = s.values ?? {};
  const [step, setStepRaw] = useState<1 | 2>(startAt ?? (s.values ? 2 : 1));
  const setStep = (n: 1 | 2) => {
    setStepRaw(n);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const [kraPin, setKraPin] = useState(v.kraPin ?? "");
  const [lookup, setLookup] = useState<LookupResult | null>(v.kraPin ? { state: "new" } : null);
  const [checking, startCheck] = useTransition();
  const [company, setCompany] = useState({ name: v.name ?? "", registrationNumber: v.registrationNumber ?? "", address: v.address ?? "" });
  const [editing, setEditing] = useState(false);
  const pinOk = /^[AP]\d{9}[A-Z]$/i.test(kraPin.trim());
  const set = (k: keyof typeof company) => (e: React.ChangeEvent<HTMLInputElement>) => setCompany((c) => ({ ...c, [k]: e.target.value }));

  // The lookup runs by itself once the PIN is complete (a letter, nine digits, a letter).
  const latest = useRef("");
  const find = (pin: string) => {
    latest.current = pin;
    startCheck(async () => {
      const r = await lookupCompanyAction(pin);
      if (latest.current !== pin) return; // typed on since; a newer lookup answers
      setLookup(r);
      setEditing(false);
      if (r.state === "known") setCompany({ name: r.name, registrationNumber: r.registrationNumber ?? "", address: r.address ?? "" });
      // KRA's registered name, when the ERP's PIN check gave one: the legal name to start from.
      if (r.state === "new") setCompany({ name: r.kraName ?? "", registrationNumber: "", address: "" });
    });
  };
  const looksWrong = kraPin.trim().length === 11 && !pinOk;
  const companyReady = (lookup?.state === "known" || lookup?.state === "new") && company.name.trim().length >= 2;
  const showCompanyFields = lookup?.state === "new" || (lookup?.state === "known" && editing);

  return (
    <form action={action} className="stack-3" noValidate>
      {step === 2 ? <RegBack onClick={() => setStep(1)} /> : null}
      <RegisterSteps at={step} onGo={setStep} />
      <Err s={s} />

      {/* Step 1: the company. Kept in the form when hidden, so one submit sends everything. */}
      <div className="stack-3 reg-panel" hidden={step !== 1}>
        <div className="field">
          <label htmlFor="kraPin">Company KRA PIN</label>
          <div className="reg-find" data-state={checking ? "checking" : lookup?.state === "known" ? "found" : looksWrong ? "invalid" : undefined}>
            <input
              id="kraPin"
              name="kraPin"
              value={kraPin}
              onChange={(e) => {
                const pin = e.target.value.toUpperCase().replace(/\s+/g, "").slice(0, 11);
                setKraPin(pin);
                setLookup(null);
                latest.current = "";
                if (/^[AP]\d{9}[A-Z]$/.test(pin)) find(pin);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
              placeholder="P051234567X"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={14}
              aria-describedby="kra-hint"
              aria-invalid={looksWrong || undefined}
              aria-busy={checking || undefined}
              autoFocus
            />
            <span className="reg-find-status" aria-hidden="true">
              {checking ? <span className="reg-spinner" /> : lookup?.state === "known" ? <span className="reg-find-tick">✓</span> : null}
            </span>
            <span className="reg-find-count" aria-hidden="true" hidden={checking || !!lookup || kraPin.length === 0}>
              {kraPin.length}/11
            </span>
          </div>
          <span className="hint" id="kra-hint">
            If you already buy from Deed, we&apos;ll link your account to your company&apos;s records.
          </span>
        </div>

        <div aria-live="polite">
          {checking ? <p className="t-small t-muted reg-reveal">Looking up the company…</p> : null}
          {looksWrong || lookup?.state === "invalid" ? <p className="notice notice-error reg-reveal">A company KRA PIN is a letter, nine digits and a letter, like P051234567X.</p> : null}
          {lookup?.state === "busy" ? <p className="notice notice-warning">Too many lookups from here. Wait a few minutes and try again.</p> : null}
          {lookup?.state === "on_portal" ? (
            <div className="notice notice-warning reg-reveal">
              <span>
                <strong>{lookup.name ?? "This company"} is already on Deed Business.</strong> Ask its administrator to invite you from Users and rules. Already invited? <Link href="/b/sign-in">Sign in</Link>.
              </span>
            </div>
          ) : null}
          {lookup?.state === "known" && !editing ? (
            <div className="reg-found reg-reveal">
              <span className="reg-found-mark" aria-hidden="true">
                ✓
              </span>
              <div>
                <p className="t-small t-muted">Found in Deed&apos;s records</p>
                <p className="reg-found-name">{company.name}</p>
                <p className="t-small t-body2">{[company.registrationNumber, company.address].filter(Boolean).join(" · ") || "No address on file yet"}</p>
                <button type="button" className="link-btn" onClick={() => setEditing(true)}>
                  Not quite right? Edit
                </button>
              </div>
            </div>
          ) : null}
          {lookup?.state === "new" ? (
            <p className="t-small t-body2 reg-reveal">
              {lookup.kraName
                ? `New to Deed. KRA has this PIN registered to ${lookup.kraName}.`
                : lookup.kraUnchecked
                  ? "New to Deed. We couldn't check this PIN with KRA just now, so Deed checks it before approving. Tell us about the company."
                  : "New to Deed. Tell us about the company."}
            </p>
          ) : null}
          {lookup?.state === "kra_not_found" ? <p className="notice notice-error reg-reveal">KRA doesn&apos;t recognise that PIN. Check it against the company&apos;s KRA PIN certificate.</p> : null}
          {lookup?.state === "kra_inactive" ? (
            <p className="notice notice-error reg-reveal">KRA lists {lookup.name ? `${lookup.name}'s` : "that"} PIN as inactive. Sort it out with KRA, or call Deed.</p>
          ) : null}
        </div>

        <div className="stack-3" hidden={!showCompanyFields}>
          <div className="field">
            <label htmlFor="name">Legal name</label>
            <input id="name" value={company.name} onChange={set("name")} autoComplete="organization" placeholder="Acme Ltd" />
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="registrationNumber">Registration number</label>
              <input id="registrationNumber" value={company.registrationNumber} onChange={set("registrationNumber")} placeholder="PVT-2016/12345" />
            </div>
            <div className="field">
              <label htmlFor="address">Registered office</label>
              <input id="address" value={company.address} onChange={set("address")} autoComplete="street-address" placeholder="Building, street, town" />
            </div>
          </div>
        </div>
        <input type="hidden" name="name" value={company.name} />
        <input type="hidden" name="registrationNumber" value={company.registrationNumber} />
        <input type="hidden" name="address" value={company.address} />

        <button type="button" className="btn btn-secondary btn-lg btn-block" disabled={!companyReady} onClick={() => setStep(2)}>
          Continue
        </button>
      </div>

      {/* Step 2: the person. */}
      <div className="stack-3 reg-panel" hidden={step !== 2}>
        <div className="reg-company-line">
          <span>
            <span className="t-small t-muted">Registering</span>
            <strong>{company.name || "your company"}</strong>
            <span className="t-small t-muted">KRA PIN {kraPin}</span>
          </span>
          <button type="button" className="link-btn" onClick={() => setStep(1)}>
            Change
          </button>
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="person">Your name</label>
            <input id="person" name="person" defaultValue={v.person} autoComplete="name" />
          </div>
          <div className="field">
            <label htmlFor="title">Your position</label>
            <select id="title" name="title" defaultValue={v.title ?? "Managing Director"}>
              {POSITIONS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="email">Work email</label>
          <input id="email" name="email" type="email" defaultValue={v.email} autoComplete="email" placeholder="you@company.co.ke" />
        </div>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="phone">Your mobile number</label>
            <input id="phone" name="phone" type="tel" defaultValue={v.phone} autoComplete="tel" placeholder="0712 345 678" />
            <span className="hint">We text a code to confirm it</span>
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input id="password" name="password" type="password" autoComplete="new-password" />
            <span className="hint">{initial ? "Type it again: we don't keep it while you change details" : "10+ characters; a short phrase works well"}</span>
          </div>
        </div>
        <p className="t-small t-muted">You&apos;ll be the administrator: you invite colleagues and set who approves what. If Deed already has you as a contact at {company.name || "the company"}, your account is linked to it.</p>
        <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending}>
          {pending ? "Checking…" : "Continue"}
        </button>
      </div>
    </form>
  );
}

export function SignInForm({ next }: { next: string }) {
  const [s, action, pending] = useActionState<FormState, FormData>(signInBusiness, {});
  return (
    <form action={action} className="stack-3" noValidate>
      <input type="hidden" name="next" value={next} />
      <Err s={s} />
      <div className="field">
        <label htmlFor="email">Work email</label>
        <input id="email" name="email" type="email" defaultValue={s.values?.email} autoComplete="username" autoFocus />
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <input id="password" name="password" type="password" autoComplete="current-password" />
        <Link href="/b/forgot" className="hint text-link">
          Forgot your password?
        </Link>
      </div>
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

export function CodeEntry({ kind, next, secret, children }: { kind: "setup" | "verify"; next: string; secret?: string; children?: ReactNode }) {
  const [s, action, pending] = useActionState<FormState, FormData>(kind === "setup" ? confirmTotpSetup : verifySecondFactor, {});
  return (
    <form action={action} className="stack-3" noValidate>
      <input type="hidden" name="next" value={next} />
      {secret ? <input type="hidden" name="secret" value={secret} /> : null}
      {children}
      <Err s={s} />
      <div className="field">
        <span className="label">6-digit code from your authenticator app</span>
        <OtpBoxes legend="6-digit code from your authenticator app" pending={pending} result={s} error={s.error} />
      </div>
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending}>
        {pending ? "Checking…" : kind === "setup" ? "Turn on and continue" : "Continue"}
      </button>
    </form>
  );
}

/** Signing in without the phone: one of the backup codes shown when the authenticator was turned on. */
export function BackupCodeEntry({ next }: { next: string }) {
  const [s, action, pending] = useActionState<FormState, FormData>(verifyBackupCode, {});
  return (
    <form action={action} className="stack-3" noValidate>
      <input type="hidden" name="next" value={next} />
      <Err s={s} />
      <div className="field">
        <label htmlFor="backupCode">Backup code</label>
        <input id="backupCode" name="backupCode" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false} placeholder="ABCDE-23456" />
        <span className="hint">Each code works once</span>
      </div>
      <button type="submit" className="btn btn-outline btn-block" disabled={pending}>
        {pending ? "Checking…" : "Use backup code"}
      </button>
    </form>
  );
}

/** My profile: new backup codes, after the password. */
export function RenewBackupCodesForm() {
  const [s, action, pending] = useActionState<FormState, FormData>(renewBackupCodes, {});
  return (
    <form action={action} className="stack-3" noValidate>
      <Err s={s} />
      <div className="field">
        <label htmlFor="backupPassword">Your password</label>
        <input id="backupPassword" name="password" type="password" autoComplete="current-password" />
      </div>
      <button type="submit" className="btn btn-outline" disabled={pending}>
        {pending ? "Making codes…" : "Make new backup codes"}
      </button>
    </form>
  );
}

export function InviteForm({ token, email }: { token: string; email: string }) {
  const [s, action, pending] = useActionState<FormState, FormData>(acceptInvite, {});
  return (
    <form action={action} className="stack-3" noValidate>
      <input type="hidden" name="token" value={token} />
      <Err s={s} />
      <p className="t-small t-muted">Joining as {email}</p>
      <div className="field">
        <label htmlFor="name">Your name</label>
        <input id="name" name="name" autoComplete="name" />
      </div>
      <div className="field">
        <label htmlFor="phone">Your mobile number</label>
        <input id="phone" name="phone" type="tel" autoComplete="tel" placeholder="0712 345 678" />
        <span className="hint">If you forget your password, we text a code here</span>
      </div>
      <NewPassword />
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending}>
        {pending ? "Joining…" : "Join"}
      </button>
    </form>
  );
}

function NewPassword({ label = "Choose a password", autoFocus }: { label?: string; autoFocus?: boolean }) {
  return (
    <div className="field">
      <label htmlFor="password">{label}</label>
      <input id="password" name="password" type="password" autoComplete="new-password" autoFocus={autoFocus} />
      <span className="hint">10+ characters; a short phrase works well</span>
    </div>
  );
}

function SmsCode({ s, pending, autoFocus, ready, label = "6-digit code from the SMS" }: { s: FormState; pending: boolean; autoFocus?: boolean; ready?: (f: HTMLFormElement) => boolean; label?: string }) {
  return (
    <div className="field">
      <span className="label">{label}</span>
      <OtpBoxes legend={label} pending={pending} result={s} error={s.error} autoFocus={autoFocus} ready={ready} />
    </div>
  );
}

/** Reset: only submit on the sixth digit once a long enough password is in. */
const passwordReady = (f: HTMLFormElement) => ((f.elements.namedItem("password") as HTMLInputElement | null)?.value.length ?? 0) >= 10;

/** Register, step 2: the SMS code (or, after an outage, just finish). */
export function RegistrationCodeForm({ confirmed }: { confirmed: boolean }) {
  const [s, action, pending] = useActionState<FormState, FormData>(confirmRegistration, {});
  if (s.values?.restart) {
    return (
      <div className="stack-3">
        <Err s={s} />
        <Link href="/b/register" className="btn btn-secondary btn-lg btn-block">
          Back to registration
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="stack-3" noValidate>
      <Err s={s} />
      {confirmed ? <p className="notice notice-success">Your phone is confirmed.</p> : <SmsCode s={s} pending={pending} />}
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending}>
        {pending ? "Creating your account…" : "Create business account"}
      </button>
    </form>
  );
}

export function ForgotForm() {
  const [s, action, pending] = useActionState<FormState, FormData>(forgotPassword, {});
  return (
    <form action={action} className="stack-3" noValidate>
      <Err s={s} />
      <div className="field">
        <label htmlFor="email">Work email</label>
        <input id="email" name="email" type="email" defaultValue={s.values?.email} autoComplete="username" autoFocus />
      </div>
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending}>
        {pending ? "Sending…" : "Text me a code"}
      </button>
    </form>
  );
}

export function ResetCodeForm() {
  const [s, action, pending] = useActionState<FormState, FormData>(resetPasswordWithCode, {});
  return (
    <form action={action} className="stack-3" noValidate>
      <Err s={s} />
      <NewPassword label="New password" autoFocus />
      <SmsCode s={s} pending={pending} autoFocus={false} ready={passwordReady} label="6-digit code from the email or SMS" />
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending}>
        {pending ? "Saving…" : "Save and sign in"}
      </button>
    </form>
  );
}

export function ResetLinkForm({ token }: { token: string }) {
  const [s, action, pending] = useActionState<FormState, FormData>(resetPasswordWithLink, {});
  return (
    <form action={action} className="stack-3" noValidate>
      <input type="hidden" name="token" value={token} />
      <Err s={s} />
      <NewPassword label="New password" />
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending}>
        {pending ? "Saving…" : "Save and sign in"}
      </button>
    </form>
  );
}
