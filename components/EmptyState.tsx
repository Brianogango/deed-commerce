import Link from "@/components/StoreLink";
import type { ReactNode } from "react";

import { Icon } from "./Icon";

/**
 * "Nothing here yet": an icon, what will appear here, and the next step when
 * there is one. `compact` is for use inside a card beside other content.
 */
export function EmptyState({ icon, children, action, compact }: { icon: string; children: ReactNode; action?: { href: string; label: string }; compact?: boolean }) {
  return (
    <div className={`state${compact ? " state-compact" : ""}`}>
      <div className="state-mark" aria-hidden="true">
        <Icon name={icon} />
      </div>
      <p>{children}</p>
      {action ? (
        <Link href={action.href} className="btn btn-secondary">
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}
