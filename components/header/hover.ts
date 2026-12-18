export function installHover(router: { push(href: string): void }) {
  const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
  const bar = document.querySelector<HTMLElement>(".hdr-r2");
  if (!bar) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const FADE = reduce ? 0 : 170;
  let openTimer: number | undefined;
  let closeTimer: number | undefined;
  const clear = () => {
    window.clearTimeout(openTimer);
    window.clearTimeout(closeTimer);
  };
  const softClose = (d: HTMLDetailsElement) => {
    if (!d.open || d.classList.contains("is-closing")) return;
    d.classList.add("is-closing");
    window.setTimeout(() => {
      d.open = false;
      d.classList.remove("is-closing", "is-switch", "by-hover");
    }, FADE);
  };
  const openOne = (d: HTMLDetailsElement) => {
    const current = bar.querySelector<HTMLDetailsElement>("details.hdr-dd[open]:not(.is-closing)");
    if (current === d) return;
    // Moving from one open panel to the next swaps it straight away, without replaying the entrance.
    d.classList.toggle("is-switch", Boolean(current));
    if (current) current.classList.remove("by-hover");
    d.classList.remove("is-closing");
    d.classList.add("by-hover");
    d.open = true;
  };
  const onOver = (e: PointerEvent) => {
    if (!fine.matches || e.pointerType !== "mouse") return;
    const d = (e.target as Element).closest<HTMLDetailsElement>("details.hdr-dd");
    if (!d) return;
    window.clearTimeout(closeTimer);
    if (d.open && !d.classList.contains("is-closing")) return;
    window.clearTimeout(openTimer);
    const anyOpen = bar.querySelector("details.hdr-dd[open]:not(.is-closing)");
    openTimer = window.setTimeout(() => openOne(d), anyOpen ? 0 : 110);
  };
  const onOut = (e: PointerEvent) => {
    if (!fine.matches || e.pointerType !== "mouse") return;
    const from = (e.target as Element).closest<HTMLDetailsElement>("details.hdr-dd");
    const to = (e.relatedTarget as Element | null)?.closest?.("details.hdr-dd");
    if (!from || to === from) return;
    window.clearTimeout(openTimer);
    if (to) return; // onOver of the next one takes over
    closeTimer = window.setTimeout(() => {
      const d = bar.querySelector<HTMLDetailsElement>("details.hdr-dd[open]");
      if (d && d.classList.contains("by-hover")) softClose(d);
    }, 220);
  };
  const onClick = (e: MouseEvent) => {
    const target = e.target as Element;
    const d = target.closest<HTMLDetailsElement>("details.hdr-dd");
    if (!d) return;
    const summary = target.closest("summary");
    if (summary) {
      // Opened by pointing: the button itself is a link to its department.
      const href = summary.getAttribute("data-href");
      if (href && fine.matches && d.open && d.classList.contains("by-hover")) {
        e.preventDefault();
        clear();
        softClose(d);
        router.push(href);
      }
      return;
    }
    // A link in the panel: fade the panel out while the page loads.
    if (target.closest("a[href]")) {
      clear();
      softClose(d);
    }
  };
  bar.addEventListener("pointerover", onOver);
  bar.addEventListener("pointerout", onOut);
  bar.addEventListener("click", onClick);
  return () => {
    clear();
    bar.removeEventListener("pointerover", onOver);
    bar.removeEventListener("pointerout", onOut);
    bar.removeEventListener("click", onClick);
  };
}
