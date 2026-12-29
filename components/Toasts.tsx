"use client";

import { useEffect, useState } from "react";
import { Toaster } from "sonner";

import { notify } from "@/lib/notify";
import { startUpdates } from "@/lib/updates-client";

const TEXT = {
  en: { offline: "You're offline. Nothing is lost; try again when you're back.", online: "Back online.", view: "View", several: (n: number) => `${n} updates on your orders.`, seeAll: "See them" },
  sw: { offline: "Huna mtandao. Hakuna kilichopotea; jaribu tena ukirudi.", online: "Mtandao umerudi.", view: "Angalia", several: (n: number) => `Taarifa ${n} mpya kuhusu oda zako.`, seeAll: "Ziangalie" },
};

/**
 * The store's notices (lib/notify.ts) and two things that keep a shopper from losing their place:
 *  - going offline and coming back is said out loud, since a button that does nothing looks broken;
 *  - an error that appears outside the screen (a long form's message at its top, the button at its
 *    bottom) is scrolled into view;
 *  - a signed-in customer is told when their order moves on (paid, ready to collect, on its way)
 *    while they are on the site, and the header's bell keeps count (lib/updates-client.ts).
 * Phones show notices at the top, clear of the buy bar and the keyboard; wider screens at the bottom right.
 */
export function Toasts() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 600px)");
    const set = () => setPhone(mq.matches);
    set();
    mq.addEventListener("change", set);
    return () => mq.removeEventListener("change", set);
  }, []);

  useEffect(() => {
    // The store's language is set on its own wrapper (app/[lang]/layout.tsx); the portals are English.
    const t = TEXT[document.querySelector(".lang-root")?.getAttribute("lang")?.startsWith("sw") ? "sw" : "en"];
    const off = () => notify.info(t.offline, "network", true);
    const on = () => {
      notify.dismiss("network");
      notify.ok(t.online);
    };
    if (!navigator.onLine) off();
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    return () => {
      window.removeEventListener("offline", off);
      window.removeEventListener("online", on);
    };
  }, []);

  useEffect(() => {
    const t = TEXT[document.querySelector(".lang-root")?.getAttribute("lang")?.startsWith("sw") ? "sw" : "en"];
    return startUpdates((fresh) => {
      // Checkout shows the payment's own result; a second notice about it would only be noise.
      if (/\/checkout(\/|$)/.test(window.location.pathname)) return;
      if (fresh.length > 2) notify.ok(t.several(fresh.length), { label: t.seeAll, href: "/account/notifications" });
      else for (const u of [...fresh].reverse()) notify.ok(u.text, { label: t.view, href: u.href });
    });
  }, []);

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const show = (el: Element) => {
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) return;
      const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--hdr-h")) || 76;
      if (r.top >= header && r.bottom <= window.innerHeight) return;
      el.scrollIntoView({ block: "center", behavior: calm.matches ? "auto" : "smooth" });
    };
    const seen = new MutationObserver((changes) => {
      for (const c of changes) {
        for (const n of c.addedNodes) {
          if (!(n instanceof Element)) continue;
          // Notices draw their own errors; this is for errors written into the page.
          if (n.closest("[data-sonner-toaster]")) continue;
          const alert = n.matches('[role="alert"]') ? n : n.querySelector('[role="alert"]');
          if (alert) {
            show(alert);
            return;
          }
        }
      }
    });
    seen.observe(document.body, { childList: true, subtree: true });
    return () => seen.disconnect();
  }, []);

  return (
    <Toaster
      position={phone ? "top-center" : "bottom-right"}
      offset={phone ? undefined : 24}
      mobileOffset={{ top: 84 }}
      gap={10}
      visibleToasts={3}
      toastOptions={{ classNames: { toast: "deed-toast", error: "deed-toast-error", actionButton: "deed-toast-action" } }}
    />
  );
}
