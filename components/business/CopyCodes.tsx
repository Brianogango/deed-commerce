"use client";

import { useState } from "react";

/** Copy or download the backup codes; printing uses the browser's own print. */
export function CopyCodes({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);
  const text = `Deed Business backup codes\nEach works once.\n\n${codes.join("\n")}\n`;
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <button
        type="button"
        className="btn btn-outline btn-sm"
        onClick={() =>
          navigator.clipboard.writeText(text).then(
            () => setCopied(true),
            () => setCopied(false),
          )
        }
      >
        {copied ? "Copied" : "Copy"}
      </button>
      <a className="btn btn-outline btn-sm" href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`} download="deed-business-backup-codes.txt">
        Download
      </a>
      <button type="button" className="btn btn-outline btn-sm" onClick={() => window.print()}>
        Print
      </button>
    </div>
  );
}
