"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

import { storeHref } from "@/lib/i18n/config";
import { useLang } from "./LangProvider";

export default function StoreLink({ href, ...props }: ComponentProps<typeof Link>) {
  const lang = useLang();
  return <Link {...props} href={typeof href === "string" ? storeHref(lang, href) : href} />;
}
