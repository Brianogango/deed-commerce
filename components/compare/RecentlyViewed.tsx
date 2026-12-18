"use client";

import { lazy, Suspense, type ComponentProps } from "react";
import { NearViewport } from "@/components/NearViewport";
import type { RecentlyViewed as Content } from "./RecentlyViewedContent";

const Panel = lazy(() => import("./RecentlyViewedContent").then((m) => ({ default: m.RecentlyViewed })));

export function RecentlyViewed(props: ComponentProps<typeof Content>) {
  return <NearViewport><Suspense fallback={null}><Panel {...props} /></Suspense></NearViewport>;
}
