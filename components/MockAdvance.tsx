"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { mockAdvanceAction } from "@/app/[lang]/checkout/actions";

/** Test sites only: move the order one step, as the ERP's order events would. */
export function MockAdvance({ number }: { number: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="dev-panel" role="note">
      <strong>Test site: play the ERP (mock)</strong>
      <button
        type="button"
        className="chip chip-sm"
        disabled={pending} aria-busy={pending}
        onClick={() =>
          start(async () => {
            await mockAdvanceAction(number);
            router.refresh();
          })
        }
      >
        {pending ? "Moving…" : "Move the order to its next step"}
      </button>
    </div>
  );
}
