import type { ReactNode } from "react";

/**
 * One button that runs a server action, with any hidden values it needs:
 * "Remove", "Make default", "Sign out of other devices". Works without script.
 */
export function ActionButton({ action, fields, className = "link-btn", children }: { action: (form: FormData) => Promise<void>; fields?: Record<string, string>; className?: string; children: ReactNode }) {
  return (
    <form action={action}>
      {Object.entries(fields ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button type="submit" className={className}>
        {children}
      </button>
    </form>
  );
}
