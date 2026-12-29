"use client";

import { useActionState, useState } from "react";

import { CREDIT_FORM_NEEDS } from "@/lib/business/credit-form";

import { type ActionState, addAddressAction, saveDocEmailsAction, applyCreditAction, changeEmailAction, changePasswordAction, resubmitOrgAction, updateCompanyAction, updateProfileAction } from "@/app/b/portal-actions";

function Msg({ s }: { s: ActionState }) {
  if (s.error)
    return (
      <p className="notice notice-error" role="alert">
        {s.error}
      </p>
    );
  if (s.ok)
    return (
      <p className="notice notice-success" role="status">
        {s.ok}
      </p>
    );
  return null;
}

/** My profile: name and phone. The phone is where password reset codes go, so a new one is confirmed with a code. */
export function ProfileForm({ name, phone }: { name: string; phone: string }) {
  const [s, action, pending] = useActionState<ActionState, FormData>(updateProfileAction, {});
  return (
    <form action={action} className="card stack-3" style={{ padding: 18 }} noValidate>
      <h2 className="t-h3">Your details</h2>
      <Msg s={s} />
      <div className="form-grid">
        <div className="field">
          <label htmlFor="name">Name</label>
          <input id="name" name="name" defaultValue={name} autoComplete="name" />
        </div>
        <div className="field">
          <label htmlFor="phone">Mobile number</label>
          <input id="phone" name="phone" type="tel" defaultValue={phone} autoComplete="tel" placeholder="0712 345 678" readOnly={s.needCode} />
          <span className="hint">Password reset codes go here</span>
        </div>
      </div>
      {s.needCode ? (
        <div className="field">
          <label htmlFor="phone-code">Code from the SMS</label>
          <input id="phone-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus />
        </div>
      ) : (
        <div className="field">
          <label htmlFor="pw-confirm">Current password (only to change your phone)</label>
          <input id="pw-confirm" name="password" type="password" autoComplete="current-password" />
        </div>
      )}
      <button type="submit" className="btn btn-secondary" disabled={pending} aria-busy={pending}>
        {pending ? "Saving…" : s.needCode ? "Confirm number" : "Save"}
      </button>
    </form>
  );
}

/** The work email you sign in with: password, then a code to the new address. */
export function EmailForm({ email }: { email: string }) {
  const [s, action, pending] = useActionState<ActionState, FormData>(changeEmailAction, {});
  return (
    <form action={action} className="card stack-3" style={{ padding: 18 }} noValidate>
      <h2 className="t-h3">Sign-in email</h2>
      <p className="t-small t-muted">You sign in with {email}. Password resets and alerts go there too.</p>
      <Msg s={s} />
      <div className="form-grid">
        <div className="field">
          <label htmlFor="new-email">New work email</label>
          <input id="new-email" name="email" type="email" autoComplete="email" readOnly={s.needCode} />
        </div>
        {s.needCode ? (
          <div className="field">
            <label htmlFor="email-code">Code from the email</label>
            <input id="email-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus />
          </div>
        ) : (
          <div className="field">
            <label htmlFor="email-pw">Current password</label>
            <input id="email-pw" name="password" type="password" autoComplete="current-password" />
          </div>
        )}
      </div>
      <button type="submit" className="btn btn-secondary" disabled={pending} aria-busy={pending}>
        {pending ? "Saving…" : s.needCode ? "Confirm email" : "Change email"}
      </button>
    </form>
  );
}

export function PasswordForm() {
  const [s, action, pending] = useActionState<ActionState, FormData>(changePasswordAction, {});
  return (
    <form action={action} className="card stack-3" style={{ padding: 18 }} noValidate>
      <h2 className="t-h3">Password</h2>
      <Msg s={s} />
      <div className="form-grid">
        <div className="field">
          <label htmlFor="current">Current password</label>
          <input id="current" name="current" type="password" autoComplete="current-password" />
        </div>
        <div className="field">
          <label htmlFor="next">New password</label>
          <input id="next" name="next" type="password" autoComplete="new-password" />
          <span className="hint">10+ characters; a short phrase works well</span>
        </div>
      </div>
      <button type="submit" className="btn btn-secondary" disabled={pending} aria-busy={pending}>
        {pending ? "Saving…" : "Change password"}
      </button>
    </form>
  );
}

export function CompanyAddressForm({ address }: { address: string }) {
  const [s, action, pending] = useActionState<ActionState, FormData>(updateCompanyAction, {});
  return (
    <form action={action} className="stack-3" noValidate>
      <Msg s={s} />
      <div className="field">
        <label htmlFor="address">Registered office</label>
        <input id="address" name="address" defaultValue={address} placeholder="Building, street, town" />
        <span className="hint">Printed on your quotations and tax invoices</span>
      </div>
      <button type="submit" className="btn btn-secondary btn-sm" disabled={pending} aria-busy={pending}>
        {pending ? "Saving…" : "Save address"}
      </button>
    </form>
  );
}

export function AddAddressForm() {
  const [s, action, pending] = useActionState<ActionState, FormData>(addAddressAction, {});
  return (
    <form action={action} className="card stack-3" style={{ padding: 18 }} noValidate>
      <h3 className="t-h3">Add a delivery address</h3>
      <Msg s={s} />
      <div className="form-grid">
        <div className="field">
          <label htmlFor="label">Name</label>
          <input id="label" name="label" placeholder="e.g. Head office" />
        </div>
        <div className="field">
          <label htmlFor="del-address">Address</label>
          <input id="del-address" name="address" placeholder="Building, floor, street, town" />
        </div>
      </div>
      <button type="submit" className="btn btn-secondary btn-sm" disabled={pending} aria-busy={pending}>
        {pending ? "Adding…" : "Add address"}
      </button>
    </form>
  );
}

/** After a decline: correct the company details and send them again. */
export function ResubmitOrg({ name, kraPin, registrationNumber }: { name: string; kraPin: string; registrationNumber: string }) {
  const [s, action, pending] = useActionState<ActionState, FormData>(resubmitOrgAction, {});
  return (
    <form action={action} className="stack-3" noValidate>
      <Msg s={s} />
      <div className="field">
        <label htmlFor="rs-name">Legal name</label>
        <input id="rs-name" name="name" defaultValue={name} />
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="rs-kra">Company KRA PIN</label>
          <input id="rs-kra" name="kraPin" defaultValue={kraPin} autoCapitalize="characters" />
        </div>
        <div className="field">
          <label htmlFor="rs-reg">Registration number</label>
          <input id="rs-reg" name="registrationNumber" defaultValue={registrationNumber} />
        </div>
      </div>
      <button type="submit" className="btn btn-secondary" disabled={pending} aria-busy={pending}>
        {pending ? "Sending…" : "Send for review again"}
      </button>
    </form>
  );
}

export function CreditForm({ contactName, contactPhone }: { contactName: string; contactPhone: string }) {
  const [s, action, pending] = useActionState<ActionState, FormData>(applyCreditAction, {});
  // Controlled, so a refused submit (a limit under KES 50,000, say) doesn't clear what was typed.
  const [limit, setLimit] = useState("");
  const [terms, setTerms] = useState("30");
  const [name, setName] = useState(contactName);
  const [phone, setPhone] = useState(contactPhone);
  const [note, setNote] = useState("");
  const [agree, setAgree] = useState(false);
  return (
    <form action={action} className="card stack-3" style={{ padding: 18 }} noValidate>
      <h2 className="t-h3">Apply for company credit</h2>
      <Msg s={s} />
      <div className="form-grid">
        <div className="field">
          <label htmlFor="limit">Credit limit you need (KES)</label>
          <input id="limit" name="limit" inputMode="numeric" placeholder="e.g. 500,000" value={limit} onChange={(e) => setLimit(e.target.value)} />
          <span className="hint">KES 50,000 or more</span>
        </div>
        <div className="field">
          <label htmlFor="terms">Pay within</label>
          <select id="terms" name="terms" value={terms} onChange={(e) => setTerms(e.target.value)}>
            <option value="30">30 days of invoice</option>
            <option value="60">60 days of invoice</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="contactName">Finance contact</label>
          <input id="contactName" name="contactName" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="contactPhone">Their mobile number</label>
          <input id="contactPhone" name="contactPhone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
      </div>
      <div className="field">
        <label htmlFor="note">Anything Deed should know (optional)</label>
        <textarea id="note" name="note" rows={3} placeholder="e.g. we buy laptops for new staff each quarter" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <label className="check-row">
        <input type="checkbox" name="agree" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        I can agree credit terms for the organisation.
      </label>
      <p className="t-small t-muted">Next you complete Deed&apos;s full credit form: {CREDIT_FORM_NEEDS}. Deed asks for an undated guarantee cheque when it approves.</p>
      <button type="submit" className="btn btn-secondary" disabled={pending} aria-busy={pending}>
        {pending ? "Opening…" : "Start the application"}
      </button>
    </form>
  );
}

/**
 * Company → Documents by email: who gets invoices, quotations, order updates and
 * the monthly statement (the ERP sends them, with the PDF).
 */
export function DocEmailsForm({ saved, suggested }: { saved: string[]; suggested: string[] }) {
  const [s, action, pending] = useActionState<ActionState, FormData>(saveDocEmailsAction, {});
  const unsaved = !saved.length;
  return (
    <form action={action} className="card stack-3" style={{ padding: 18 }} noValidate>
      <h2 className="t-h3">Documents by email</h2>
      <p className="t-small t-muted">Invoices, quotations and receipts arrive as PDFs, with order updates and a statement on the 1st of each month. Up to five addresses, separated by commas.</p>
      <Msg s={s} />
      <div className="field">
        <label htmlFor="doc-emails">Send them to</label>
        <input id="doc-emails" name="emails" type="text" inputMode="email" autoComplete="off" defaultValue={(saved.length ? saved : suggested).join(", ")} placeholder="accounts@yourcompany.co.ke" />
        {unsaved ? <span className="hint">{suggested.length ? "Suggested from your finance team. Not saved yet: until you save, they go to the company email Deed holds." : "Until you save an address, they go to the company email Deed holds."}</span> : null}
      </div>
      <button type="submit" className="btn btn-secondary" disabled={pending} aria-busy={pending}>
        {pending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}
