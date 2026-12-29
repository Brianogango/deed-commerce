"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { mockAdvanceReturnAction } from "@/app/[lang]/account/returns/actions";

/** Test sites only: work the return through the ERP After-sales queue. */
export function MockReturnAdvance({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="dev-panel" role="note" style={{ marginTop: 16 }}>
      <strong>Test site: play ERP After-sales (mock)</strong>
      <button
        type="button"
        className="chip chip-sm"
        disabled={pending} aria-busy={pending}
        onClick={() =>
          start(async () => {
            await mockAdvanceReturnAction(id);
            router.refresh();
          })
        }
      >
        {pending ? "Moving…" : "Move the return to its next step"}
      </button>
    </div>
  );
}
