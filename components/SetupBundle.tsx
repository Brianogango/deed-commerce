"use client";

import { lazy, Suspense, type ComponentProps } from "react";
import type { SetupBundle as Content } from "./SetupBundleContent";

const Panel = lazy(() => import("./SetupBundleContent").then((m) => ({ default: m.SetupBundle })));

export function SetupBundle(props: ComponentProps<typeof Content>) {
  return <Suspense fallback={<p role="status">{props.tiles.map((tile) => tile.name).join(" · ")}</p>}><Panel {...props} /></Suspense>;
}
export type { SetupTile } from "./SetupBundleContent";
