"use client";

import { type ReactNode, useActionState, useEffect, useRef, useState } from "react";

import { scanAction, type ScanState } from "@/app/[lang]/xpress/app/actions";

type Detector = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };

/**
 * Scan parcels in (A5.4): point the camera at the parcel label; custody moves
 * to the agent and the customer gets their code by SMS. Phones without a
 * barcode reader in the browser can type the order number instead.
 */
export function ParcelScanner({ icons }: { icons: { check: ReactNode; alert: ReactNode } }) {
  const [state, action, pending] = useActionState<ScanState, FormData>(scanAction, {});
  const video = useRef<HTMLVideoElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [camera, setCamera] = useState<"off" | "on" | "unsupported" | "denied">("off");
  const last = useRef<string>("");

  useEffect(() => {
    const W = window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector };
    if (!W.BarcodeDetector || !navigator.mediaDevices?.getUserMedia) {
      setCamera("unsupported");
      return;
    }
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;
    const detector = new W.BarcodeDetector({ formats: ["qr_code", "code_128", "code_39"] });
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then((s) => {
        stream = s;
        if (!video.current) return;
        video.current.srcObject = s;
        void video.current.play();
        setCamera("on");
        timer = setInterval(async () => {
          if (!video.current || video.current.readyState < 2) return;
          const codes = await detector.detect(video.current).catch(() => []);
          const value = codes[0]?.rawValue;
          if (value && value !== last.current && input.current && form.current) {
            last.current = value;
            input.current.value = value;
            form.current.requestSubmit();
          }
        }, 400);
      })
      .catch(() => setCamera("denied"));
    return () => {
      if (timer) clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="stack-4">
      <div className="scan-view">
        <video ref={video} muted playsInline aria-label="Camera view" hidden={camera !== "on"} />
        <span className="scan-frame" aria-hidden="true" />
        <p className="scan-hint">
          {camera === "on"
            ? "Point at the parcel label"
            : camera === "denied"
              ? "Camera blocked. Allow it in your browser, or type the number below."
              : camera === "unsupported"
                ? "This browser can't read labels. Type the order number below."
                : "Starting the camera…"}
        </p>
      </div>
      {state.message ? (
        <p className={`notice ${state.ok ? "notice-info" : "notice-error"}`} role="status">
          {state.ok ? icons.check : icons.alert}
          <span>{state.message}</span>
        </p>
      ) : null}
      <form ref={form} action={action} className="search-page-form" style={{ marginTop: 0 }}>
        <label className="search-field">
          <span className="visually-hidden">Order number</span>
          <input ref={input} name="code" placeholder="Or type the order number, e.g. DC-10482" autoCapitalize="characters" />
        </label>
        <button type="submit" className="btn btn-secondary" disabled={pending} aria-busy={pending}>
          {pending ? "Receiving…" : "Receive"}
        </button>
      </form>
    </div>
  );
}
