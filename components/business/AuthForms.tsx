"use client";

import { type ReactNode, useActionState } from "react";

import { acceptInvite, confirmTotpSetup, type FormState, registerOrganisation, signInBusiness, verifySecondFactor } from "@/app/b/auth-actions";

function Err({ s }: { s: FormState }) {
  return s.error ? (
    <p className="notice notice-error" role="alert">
      {s.error}
    </p>
  ) : null;
}

/** Register your organisation (A1.14). */
export function RegisterForm() {
  const [s, action, pending] = useActionState<FormState, FormData>(registerOrganisation, {});
  const v = s.values ?? {};
  return (
    <form action={action} className="stack-3" noValidate>
      <Err s={s} />
      <div className="field">
        <label htmlFor="name">Legal name</label>
        <input id="name" name="name" defaultValue={v.name} autoComplete="organization" placeholder="Acme Ltd" />
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="kraPin">Company KRA PIN</label>
          <input id="kraPin" name="kraPin" defaultValue={v.kraPin} placeholder="P051234567X" autoCapitalize="characters" />
        </div>
        <div className="field">
          <label htmlFor="registrationNumber">Registration number</label>
          <input id="registrationNumber" name="registrationNumber" defaultValue={v.registrationNumber} placeholder="PVT-2016/12345" />
        </div>
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="person">Your name</label>
          <input id="person" name="person" defaultValue={v.person} autoComplete="name" />
        </div>
        <div className="field">
          <label htmlFor="title">Your position</label>
          <select id="title" name="title" defaultValue={v.title ?? "Managing Director"}>
            {["Managing Director", "Finance head", "Department head", "Procurement", "ICT manager"].map((t) => (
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
          <label htmlFor="phone">Phone</label>
          <input id="phone" name="phone" type="tel" defaultValue={v.phone} autoComplete="tel" />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" name="password" type="password" autoComplete="new-password" />
          <span className="hint">10+ characters; a short phrase works well</span>
        </div>
      </div>
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending}>
        {pending ? "Creating…" : "Create business account"}
      </button>
      <p className="t-small t-muted" style={{ textAlign: "center" }}>
        Reviewed by Deed within one working day. You&apos;ll set up an authenticator app next.
      </p>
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
        <label htmlFor="code">6-digit code from your authenticator app</label>
        <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="code-input" autoFocus />
      </div>
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending}>
        {pending ? "Checking…" : kind === "setup" ? "Turn on and continue" : "Continue"}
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
        <label htmlFor="password">Choose a password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" />
        <span className="hint">10+ characters; a short phrase works well</span>
      </div>
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending}>
        {pending ? "Joining…" : "Join"}
      </button>
    </form>
  );
}
