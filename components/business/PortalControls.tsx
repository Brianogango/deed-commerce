"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";

import { type ActionState, addRuleAction, assignDeviceAction, attachLpoAction, bulkRepairAction, deactivateUserAction, inviteAction, resetLinkAction, resetMfaAction, setRuleFallbackAction, toggleRuleAction } from "@/app/b/portal-actions";
import { ROLE_LABEL, ROLES } from "@/lib/business/roles";

function Msg({ s }: { s: ActionState | null }) {
  if (!s) return null;
  if (s.error) return <p className="t-small" style={{ color: "var(--error)" }}>{s.error}</p>;
  if (s.ok) return <p className="t-small t-success" style={{ overflowWrap: "anywhere" }}>{s.ok}</p>;
  return null;
}

/** Attach an LPO to an order (A4.5). */
export function AttachLpo({ orderNumber }: { orderNumber: string }) {
  const [open, setOpen] = useState(false);
  const [lpo, setLpo] = useState("");
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<ActionState | null>(null);
  if (!open) {
    return (
      <button type="button" className="text-link link-plain" onClick={() => setOpen(true)}>
        Attach LPO ›
      </button>
    );
  }
  return (
    <span className="decide">
      <input className="decide-note" value={lpo} onChange={(e) => setLpo(e.target.value)} placeholder="LPO number" aria-label="LPO number" />
      <button type="button" className="btn btn-outline btn-sm" disabled={busy} aria-busy={busy} onClick={() => start(async () => setMsg(await attachLpoAction(orderNumber, lpo)))}>
        Attach
      </button>
      <Msg s={msg} />
    </span>
  );
}

/** Devices and bulk repair (A4.7): one ERP repair request for every selected serial; collection is arranged once. */
/** Who has a device: click to type a name (or pick a colleague); Enter or leaving the field saves. */
function DeviceUser({ serialRef, model, user, people, canAssign }: { serialRef: string; model: string; user: string; people: string[]; canAssign: boolean }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(user);
  const [shown, setShown] = useState(user);
  const [busy, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  if (!canAssign) return <>{shown || "—"}</>;
  const save = () =>
    start(async () => {
      if (value.trim() === shown) return setEditing(false);
      const r = await assignDeviceAction(serialRef, value);
      if (r.error) return setErr(r.error);
      setShown(value.trim());
      setErr(null);
      setEditing(false);
    });
  if (!editing) {
    return (
      <button type="button" className="device-user" onClick={() => setEditing(true)} aria-label={`Who has the ${model}? ${shown || "Not assigned"}`}>
        {shown || <span className="t-muted">Assign</span>}
        <span aria-hidden="true" className="device-user-pen">✎</span>
      </button>
    );
  }
  return (
    <span className="decide">
      <input
        className="decide-note"
        value={value}
        list="device-people"
        autoFocus
        onFocus={(e) => e.target.select()}
        disabled={busy}
        placeholder="Name or desk"
        aria-label={`Who has the ${model}`}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") {
            setValue(shown);
            setEditing(false);
          }
        }}
        onBlur={save}
      />
      <datalist id="device-people">
        {people.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>
      {err ? <span className="t-small" style={{ color: "var(--error)" }}>{err}</span> : null}
    </span>
  );
}

export function DeviceTable({ devices, people = [], canAssign = false }: { devices: { serialRef: string; serialMasked: string; model: string; user: string; warranty: string; warrantyTone: string; status: string }[]; people?: string[]; canAssign?: boolean }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<ActionState | null>(null);
  return (
    <>
      <div className="section-head">
        <h1 className="t-h1">Devices</h1>
        <button type="button" className="btn btn-secondary" disabled={!picked.length || busy} onClick={() => start(async () => setMsg(await bulkRepairAction(picked, note)))}>
          {busy ? "Booking…" : `Book repairs for selected (${picked.length})`}
        </button>
      </div>
      {picked.length ? (
        <div className="field" style={{ marginBottom: 12 }}>
          <label htmlFor="repair-note">What&apos;s wrong? (optional)</label>
          <input id="repair-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Screen flicker on both" />
        </div>
      ) : null}
      <Msg s={msg} />
      <div className="table-wrap" tabIndex={0}>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">
                <span className="visually-hidden">Select</span>
              </th>
              <th scope="col">Serial</th>
              <th scope="col">Model</th>
              <th scope="col">User</th>
              <th scope="col">Warranty</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {devices.map((d) => (
              <tr key={d.serialRef}>
                <td>
                  <input type="checkbox" aria-label={`Select ${d.model} ${d.serialMasked}`} checked={picked.includes(d.serialRef)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, d.serialRef] : p.filter((x) => x !== d.serialRef)))} />
                </td>
                <td>
                  <strong>{d.serialMasked}</strong>
                </td>
                <td>{d.model}</td>
                <td>
                  <DeviceUser serialRef={d.serialRef} model={d.model} user={d.user} people={people} canAssign={canAssign} />
                </td>
                <td>
                  <span className={`status-chip ${d.warrantyTone}`}>{d.warranty}</span>
                </td>
                <td>{d.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

export function InviteUser({ titles }: { titles: string[] }) {
  const [s, action, pending] = useActionState<ActionState, FormData>(inviteAction, {});
  return (
    <form action={action} className="card stack-3" style={{ padding: 18 }}>
      <h3 className="t-h3">Invite someone</h3>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="inv-email">Work email</label>
          <input id="inv-email" name="email" type="email" />
        </div>
        <div className="field">
          <label htmlFor="inv-title">Position (for approval rules)</label>
          <input id="inv-title" name="title" list="titles" placeholder="e.g. Department head" />
          <datalist id="titles">
            {titles.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </div>
        <div className="field">
          <label htmlFor="inv-dept">Department</label>
          <input id="inv-dept" name="department" placeholder="e.g. Finance" />
        </div>
        <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontSize: 14, fontWeight: 700 }}>Roles</legend>
          <div className="chips">
            {ROLES.map((r) => (
              <label key={r} className="check-row" style={{ fontSize: 14 }}>
                <input type="checkbox" name="roles" value={r} defaultChecked={r === "requester"} />
                {ROLE_LABEL[r]}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <p className="t-small t-muted">Approvers, finance and administrators must set up an authenticator app at first sign-in.</p>
      <button type="submit" className="btn btn-secondary" disabled={pending} aria-busy={pending}>
        {pending ? "Creating…" : "Create invite link"}
      </button>
      {s.error ? <p className="t-small" style={{ color: "var(--error)" }}>{s.error}</p> : null}
      {s.ok ? (
        <p className="notice notice-success" style={{ wordBreak: "break-all" }}>
          <span>
            Invite link (valid 7 days; share it with them directly): <code data-invite>{s.ok}</code>
          </span>
        </p>
      ) : null}
    </form>
  );
}

export function UserActions({ userId, others, hasMfa }: { userId: string; others: { id: string; name: string }[]; hasMfa: boolean }) {
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<ActionState | null>(null);
  const [delegate, setDelegate] = useState(others[0]?.id ?? "");
  const [mode, setMode] = useState<"none" | "deactivate">("none");
  return (
    <span className="decide">
      {mode === "deactivate" ? (
        <>
          <select value={delegate} onChange={(e) => setDelegate(e.target.value)} aria-label="Delegate">
            {others.map((o) => (
              <option key={o.id} value={o.id}>
                Hand approvals to {o.name}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-danger btn-sm" disabled={busy} aria-busy={busy} onClick={() => start(async () => setMsg(await deactivateUserAction(userId, delegate)))}>
            Deactivate
          </button>
        </>
      ) : (
        <>
          <button type="button" className="link-btn" onClick={() => setMode("deactivate")}>
            Deactivate
          </button>
          {hasMfa ? (
            <button type="button" className="link-btn" disabled={busy} aria-busy={busy} onClick={() => start(async () => setMsg(await resetMfaAction(userId)))}>
              Reset authenticator
            </button>
          ) : null}
          <button type="button" className="link-btn" disabled={busy} aria-busy={busy} onClick={() => start(async () => setMsg(await resetLinkAction(userId)))}>
            Password reset link
          </button>
        </>
      )}
      <Msg s={msg} />
    </span>
  );
}

export function AddRule() {
  const [s, action, pending] = useActionState<ActionState, FormData>(addRuleAction, {});
  const router = useRouter();
  // See ToggleRule: show the new rule without a reload.
  useEffect(() => {
    if (s.ok) router.refresh();
  }, [s, router]);
  return (
    <form action={action} className="card stack-3" style={{ padding: 18 }}>
      <h3 className="t-h3">Add a rule</h3>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="r-min">From (KES)</label>
          <input id="r-min" name="min" inputMode="numeric" defaultValue="0" />
        </div>
        <div className="field">
          <label htmlFor="r-max">Up to (KES, blank for no limit)</label>
          <input id="r-max" name="max" inputMode="numeric" />
        </div>
        <div className="field full">
          <label htmlFor="r-steps">Who approves, in order</label>
          <input id="r-steps" name="steps" placeholder="Department head, Finance head" />
        </div>
        <div className="field full">
          <label htmlFor="r-fallback">If nobody in a step can approve (for example they raised the request)</label>
          <input id="r-fallback" name="fallback" defaultValue="Managing Director" />
        </div>
      </div>
      <label className="check-row">
        <input type="checkbox" name="offCatalogue" /> Applies to off-catalogue items
      </label>
      <button type="submit" className="btn btn-outline" disabled={pending} aria-busy={pending}>
        + Add rule
      </button>
      {s.error ? <p className="t-small" style={{ color: "var(--error)" }}>{s.error}</p> : null}
    </form>
  );
}

/**
 * The portal is served at business.deed.africa/settings and rewritten to /b/settings,
 * so the action's revalidatePath doesn't refresh what the admin sees. Refresh here.
 */
export function ToggleRule({ id, active }: { id: string; active: boolean }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      className="link-btn"
      disabled={busy} aria-busy={busy}
      onClick={() =>
        start(async () => {
          await toggleRuleAction(id);
          router.refresh();
        })
      }
    >
      {busy ? "Saving…" : active ? "Turn off" : "Turn on"}
    </button>
  );
}

export function RuleFallback({ id, value, titles }: { id: string; value: string | null; titles: string[] }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const options = value && !titles.includes(value) ? [value, ...titles] : titles;
  return (
    <select
      aria-label="Fallback approver"
      value={value ?? ""}
      disabled={busy}
      onChange={(e) => {
        const v = e.target.value;
        start(async () => {
          await setRuleFallbackAction(id, v);
          router.refresh();
        });
      }}
    >
      <option value="">No fallback</option>
      {options.map((t) => (
        <option key={t} value={t}>
          {t}
        </option>
      ))}
    </select>
  );
}
