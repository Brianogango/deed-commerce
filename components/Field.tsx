import type { InputHTMLAttributes } from "react";

/**
 * A labelled form field (§14.4): label above, the error under it in plain words,
 * tied to the input for screen readers. `full` spans both columns of a .form-grid.
 */
export function Field({ id, label, error, full, ...input }: { id: string; label: string; error?: string; full?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  const errorId = `${id}-error`;
  return (
    <div className={`field${full ? " full" : ""}`}>
      <label htmlFor={id}>{label}</label>
      <input id={id} {...input} {...(error ? { "aria-invalid": true, "aria-describedby": errorId } : {})} />
      {error ? (
        <p className="error" id={errorId} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
