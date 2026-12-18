import { formatTimeLeft } from "@/lib/format";

export function installChromeEffects() {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;

  let frame = 0;
  const onScroll = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      root.classList.toggle("is-scrolled", window.scrollY > window.innerHeight * 1.5);
      // Past the top of the page: phones fold the header to logo and search (more room for products).
      root.classList.toggle("is-past-top", window.scrollY > 160);
    });
  };
  const onClick = (e: MouseEvent) => {
    const target = e.target as Element | null;
    // "Copy link" on product pages: copy this page's address and say so in place.
    const copy = target?.closest?.<HTMLElement>("[data-copy-link]");
    if (copy) {
      navigator.clipboard?.writeText(window.location.href).then(() => {
        const label = copy.lastChild;
        if (!label || label.nodeType !== Node.TEXT_NODE) return;
        const before = label.textContent;
        label.textContent = ` ${copy.dataset.copied ?? "Copied"}`;
        setTimeout(() => (label.textContent = before), 2000);
      }, () => {});
      return;
    }
    if (!target?.closest?.(".to-top")) return;
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  };

  const tick = () =>
    document.querySelectorAll<HTMLElement>("[data-ends-at]").forEach((el) => {
      const text = formatTimeLeft(el.dataset.endsAt!, Date.now(), el.dataset.lang === "sw" ? "sw" : "en");
      if (el.textContent !== text) el.textContent = text;
    });
  tick();
  const timer = setInterval(tick, 30_000);

  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("click", onClick);
  onScroll();
  return () => {
    window.removeEventListener("scroll", onScroll);
    document.removeEventListener("click", onClick);
    cancelAnimationFrame(frame);
    clearInterval(timer);
  };
}
