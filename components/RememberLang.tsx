"use client";

import { useEffect } from "react";

/** Someone who lands on a /sw page keeps Kiswahili as they follow links (until they switch back). */
export function RememberLang() {
  useEffect(() => {
    if (!document.cookie.split("; ").some((c) => c.startsWith("deed_lang="))) {
      document.cookie = `deed_lang=sw; path=/; max-age=${365 * 86_400}; samesite=lax`;
    }
  }, []);
  return null;
}
