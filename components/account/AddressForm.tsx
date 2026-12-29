"use client";

import { useActionState, useEffect, useRef } from "react";

import { addAddress, type AddressState } from "@/app/[lang]/account/profile/actions";
import { notify } from "@/lib/notify";

import { Field } from "../Field";

export interface AddressFormText {
  label: string;
  labelHint: string;
  recipient: string;
  phone: string;
  town: string;
  townHint: string;
  street: string;
  landmark: string;
  landmarkHint: string;
  save: string;
  saving: string;
  saved: string;
}

/** Add a delivery address (A3.11). The form clears once the address is saved. */
export function AddressForm({ t, defaultName, defaultPhone }: { t: AddressFormText; defaultName: string; defaultPhone: string }) {
  const [state, action, pending] = useActionState<AddressState, FormData>(addAddress, {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!state.saved) return;
    formRef.current?.reset();
    notify.ok(t.saved);
    // Only when a save comes back (the text is left out of the list on purpose).
  }, [state]);
  const e = state.errors ?? {};
  // A form empties itself after every send, so what was typed comes back from the server when a field needs fixing.
  const v = state.values;
  return (
    <form ref={formRef} action={action} className="form-grid" noValidate>
      <Field id="addr-label" name="label" label={t.label} placeholder={t.labelHint} maxLength={40} defaultValue={v?.label ?? ""} full />
      <Field id="addr-recipient" name="recipient" label={t.recipient} autoComplete="name" defaultValue={v?.recipient ?? defaultName} error={e.recipient} />
      <Field id="addr-phone" name="phone" label={t.phone} type="tel" inputMode="tel" autoComplete="tel" defaultValue={v?.phone ?? defaultPhone} error={e.phone} />
      <Field id="addr-town" name="town" label={t.town} placeholder={t.townHint} autoComplete="address-level2" defaultValue={v?.town ?? ""} error={e.town} />
      <Field id="addr-street" name="street" label={t.street} autoComplete="street-address" defaultValue={v?.street ?? ""} error={e.street} />
      <Field id="addr-landmark" name="landmark" label={t.landmark} placeholder={t.landmarkHint} defaultValue={v?.landmark ?? ""} full />
      {state.error ? (
        <p className="error full" role="alert">
          {state.error}
        </p>
      ) : null}
      <div className="full">
        <button type="submit" className="btn btn-secondary" disabled={pending} aria-busy={pending}>
          {pending ? t.saving : t.save}
        </button>
      </div>
    </form>
  );
}
