/**
 * Add-to-cart travel (§14.5): a copy of the product picture arcs into the cart
 * in 450 ms, shrinking to 15%. Reduced motion: no flight (the count still rolls).
 */
export function flyToCart(source: HTMLElement | null | undefined): void {
  if (!source || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const target = [...document.querySelectorAll<HTMLElement>(".nav-cart, .tab-icon")].find((el) => el.offsetParent !== null);
  if (!target) return;
  const a = source.getBoundingClientRect();
  const b = target.getBoundingClientRect();
  const clone = source.cloneNode(true) as HTMLElement;
  Object.assign(clone.style, { position: "fixed", left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, zIndex: "80", pointerEvents: "none", margin: "0" });
  document.body.appendChild(clone);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  clone
    .animate(
      [
        { transform: "translate(0, 0) scale(1)", opacity: 1 },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 120}px) scale(0.5)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) scale(0.15)`, opacity: 0.4 },
      ],
      { duration: 450, easing: "cubic-bezier(0.3, 0, 0.2, 1)" },
    )
    .finished.finally(() => clone.remove());
}

/** The product picture on a product page: the gallery slide in view. */
export function galleryPicture(): HTMLElement | null {
  return document.querySelector<HTMLElement>(".gallery-slide:not([aria-hidden='true']) img, .gallery-slide:not([aria-hidden='true']) .ph");
}
