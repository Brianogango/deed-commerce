"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";

import { type ActionState, addRuleAction, bulkRepairAction, deactivateUserAction, inviteAction, resetLinkAction, resetMfaAction, setRuleFallbackAction, toggleRuleAction } from "@/app/b/portal-actions";
import { ROLE_LABEL, ROLES } from "@/lib/business/roles";

function Msg({ s }: { s: ActionState | null }) {
  if (!s) return null;
  if (s.error) return <p className="t-small" style={{ color: "var(--error)" }}>{s.error}</p>;
  if (s.ok) return <p className="t-small t-success" style={{ overflowWrap: "anywhere" }}>{s.ok}</p>;
  return null;
}

/**
 * Attach the signed LPO to an order (A4.5): its number and a scan or photo of
 * the LPO itself. The file goes to /b/orders/lpo, which checks it before the
 * ERP does (lib/business/lpo-file.ts); here the browser only saves a wasted
 * upload by refusing the obviously wrong kind or size first.
 */
const LPO_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const LPO_MAX = 5 * 1024 * 1024;

export function AttachLpo({ orderNumber, lpo: current, company, replacing = false }: { orderNumber: string; lpo?: string | null; company: string; replacing?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(!replacing);
  const [lpo, setLpo] = useState(current ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [signed, setSigned] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<ActionState | null>(null);
  const id = `lpo-${orderNumber.replace(/[^\w]+/g, "-")}`;

  const choose = (f: File | null) => {
    setMsg(null);
    if (f && !LPO_TYPES.includes(f.type)) {
      setFile(null);
      return setMsg({ error: "Upload the signed LPO as a PDF, or a JPG or PNG photo of it." });
    }
    if (f && f.size > LPO_MAX) {
      setFile(null);
      return setMsg({ error: "The LPO must be 5 MB or smaller. Scan it at a lower quality or as fewer pages." });
    }
    setFile(f);
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (lpo.trim().length < 3) return setMsg({ error: "Enter the LPO number." });
    if (!file) return setMsg({ error: "Choose the signed LPO to upload." });
    if (!signed) return setMsg({ error: "Confirm the LPO is signed by someone authorised to order for your organisation." });
    setBusy(true);
    setMsg(null);
    try {
      const body = new FormData();
      body.set("order", orderNumber);
      body.set("lpo", lpo.trim());
      body.set("signed", "on");
      body.set("file", file);
      const res = await fetch("/b/orders/lpo", { method: "POST", body });
      const out = (await res.json().catch(() => null)) as { ok?: string; error?: string } | null;
      if (!res.ok || !out?.ok) return setMsg({ error: out?.error ?? "The LPO couldn't be uploaded. Try again." });
      setMsg({ ok: out.ok });
      setFile(null);
      setSigned(false);
      router.refresh();
    } catch {
      setMsg({ error: "The upload didn't go through. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button type="button" className="text-link link-plain" onClick={() => setOpen(true)}>
        Upload a corrected LPO ›
      </button>
    );
  }
  return (
    <form onSubmit={send} className="stack-3 lpo-form" noValidate>
      <div className="form-grid">
        <div className="field">
          <label htmlFor={`${id}-n`}>LPO number</label>
          <input id={`${id}-n`} value={lpo} onChange={(e) => setLpo(e.target.value)} maxLength={40} autoComplete="off" placeholder="e.g. LPO-2026/0041" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-f`}>Signed LPO</label>
          <input id={`${id}-f`} type="file" accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" onChange={(e) => choose(e.target.files?.[0] ?? null)} />
          <span className="hint">A scan or photo of the LPO with its signature and stamp. PDF, JPG or PNG, up to 5 MB.</span>
        </div>
      </div>
      <label className="check-row">
        <input type="checkbox" checked={signed} onChange={(e) => setSigned(e.target.checked)} />
        This LPO is signed by someone authorised to order for {company}.
      </label>
      <Msg s={msg} />
      <div>
        <button type="submit" className="btn btn-secondary" disabled={busy} aria-busy={busy}>
          {busy ? "Uploading…" : "Attach the signed LPO"}
        </button>
      </div>
    </form>
  );
}

/** Devices and bulk repair (A4.7): one ERP repair request for every selected serial; collection is arranged once. */
export function DeviceTable({ devices }: { devices: { serialRef: string; serialMasked: string; model: string; warranty: string; warrantyTone: string; status: string; inRepair?: boolean }[] }) {
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<ActionState | null>(null);
  return (
    <>
      <div className="section-head">
        <h1 className="t-h1">Devices</h1>
        <button type="button" className="btn btn-secondary" disabled={!picked.length || busy} onClick={() =>
            start(async () => {
              const out = await bulkRepairAction(picked, note);
              setMsg(out);
              // Booked: nothing stays ticked, and the list shows these devices as "Repair requested".
              if (out.ok) {
                setPicked([]);
                setNote("");
                router.refresh();
              }
            })
          }
          aria-busy={busy}
        >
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
              <th scope="col">Warranty</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {devices.map((d) => (
              <tr key={d.serialRef}>
                <td>
                  <input type="checkbox" aria-label={d.inRepair ? `${d.model} ${d.serialMasked}: a repair is already requested` : `Select ${d.model} ${d.serialMasked}`} disabled={d.inRepair} title={d.inRepair ? "A repair is already asked for or under way. Follow it under Repairs." : undefined} checked={!d.inRepair && picked.includes(d.serialRef)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, d.serialRef] : p.filter((x) => x !== d.serialRef)))} />
                </td>
                <td>
                  <strong>{d.serialMasked}</strong>
                </td>
                <td>{d.model}</td>
                <td>
                  <span className={`status-chip ${d.warrantyTone}`}>{d.warranty}</span>
                </td>
                <td>
                  {d.inRepair ? (
                    <a href="/b/repairs" className="status-chip tone-info">
                      {d.status}
                    </a>
                  ) : (
                    d.status
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!devices.length ? <p className="t-body2" style={{ marginTop: 12 }}>No devices yet. Laptops, desktops and other serial-numbered items appear here once your orders are delivered, with their warranty.</p> : null}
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
