"use client";

import { useActionState } from "react";

import { bookRepair, trackRepair } from "./actions";

export function BookRepairForm({ t, signedIn, device, serialMasked, back }: { t: string; signedIn: boolean; device: string; serialMasked: string; back: string }) {
  const [state, action, pending] = useActionState(bookRepair, {});
  return (
    <form action={action} className="stack-3">
      <input type="hidden" name="t" value={t} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="serialMasked" value={serialMasked} />
      {signedIn ? null : (
        <div className="field">
          <label htmlFor="phone">Phone number</label>
          <input id="phone" name="phone" type="tel" inputMode="tel" placeholder="0712 345 678" />
        </div>
      )}
      <div className="field">
        <label htmlFor="device">Device</label>
        <input id="device" name="device" defaultValue={device} placeholder="e.g. Lenovo ThinkPad T480" />
        {serialMasked ? <span className="hint">S/N {serialMasked}</span> : null}
      </div>
      <div className="field">
        <label htmlFor="reported">What&apos;s wrong?</label>
        <textarea id="reported" name="reported" placeholder="e.g. It doesn't power on." />
      </div>
      {state.error ? (
        <p className="notice notice-error" role="alert">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-secondary btn-lg btn-block" disabled={pending} aria-busy={pending}>
        {pending ? "Booking…" : "Book the repair"}
      </button>
      <p className="t-small t-muted">Bring it to the Deed shop or any Deed Xpress point, or we can collect it.</p>
    </form>
  );
}

export function TrackRepairForm() {
  const [state, action, pending] = useActionState(trackRepair, {});
  return (
    <form action={action} className="stack-3">
      <div className="field">
        <label htmlFor="number">Repair reference</label>
        <input id="number" name="number" placeholder="REP-2026-00124" autoCapitalize="characters" />
      </div>
      <div className="field">
        <label htmlFor="phone">Phone number</label>
        <input id="phone" name="phone" type="tel" inputMode="tel" placeholder="0712 345 678" />
      </div>
      {state.error ? (
        <p className="notice notice-error" role="alert">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn btn-secondary btn-block" disabled={pending} aria-busy={pending}>
        {pending ? "Looking…" : "Find my repair"}
      </button>
    </form>
  );
}
