"use client";

import { lazy, Suspense, type ComponentProps } from "react";
import { NearViewport } from "@/components/NearViewport";
import type { SubscribeForm as Content } from "./SubscribeFormContent";

const Panel = lazy(() => import("./SubscribeFormContent").then((m) => ({ default: m.SubscribeForm })));

export function SubscribeForm(props: ComponentProps<typeof Content>) {
  return <NearViewport><Suspense fallback={null}><Panel {...props} /></Suspense></NearViewport>;
}
