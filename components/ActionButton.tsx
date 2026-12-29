import type { ReactNode } from "react";

import { SubmitButton } from "./SubmitButton";

/**
 * One button that runs a server action, with any hidden values it needs:
 * "Remove", "Make default", "Sign out of other devices". Works without script.
 * The button is busy while the action runs; `done` is said in a notice afterwards.
 */
export function ActionButton({ action, fields, className = "link-btn", done, children }: { action: (form: FormData) => Promise<void>; fields?: Record<string, string>; className?: string; done?: string; children: ReactNode }) {
  return (
    <form action={action}>
      {Object.entries(fields ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <SubmitButton className={className} done={done}>
        {children}
      </SubmitButton>
    </form>
  );
}
