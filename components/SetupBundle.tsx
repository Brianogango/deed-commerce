"use client";

import { lazy, Suspense, type ComponentProps } from "react";
import { NearViewport } from "@/components/NearViewport";
import type { SetupBundle as Content } from "./SetupBundleContent";

const Panel = lazy(() => import("./SetupBundleContent").then((m) => ({ default: m.SetupBundle })));

export function SetupBundle(props: ComponentProps<typeof Content>) {
  return <NearViewport><Suspense fallback={null}><Panel {...props} /></Suspense></NearViewport>;
}
export type { SetupTile } from "./SetupBundleContent";
