/**
 * The photo on a product card. Same optimiser as every other photo (AVIF/WebP through /_next/image), written out
 * here so the browser can build it from the photo's address: a card is at most 300 px wide, or half a phone, so
 * three sizes cover it on any screen. The widths must be ones Next.js allows (its default deviceSizes/imageSizes).
 */
const WIDTHS = [384, 640, 828];
export const CARD_SIZES = "(max-width: 900px) 50vw, 300px";

const at = (url: string, w: number) => `/_next/image?url=${encodeURIComponent(url)}&w=${w}&q=75`;
/** Drawings are sent as they are. */
const plain = (url: string) => url.endsWith(".svg");

export const cardSrc = (url: string): string => (plain(url) ? url : at(url, 640));
export const cardSrcSet = (url: string): string | undefined => (plain(url) ? undefined : WIDTHS.map((w) => `${at(url, w)} ${w}w`).join(", "));

/**
 * Keeps only the sizes a screen could use for this `sizes` (up to twice its width): Next.js lists every width to
 * 3,840 px, about 2 KB a photo, and a page sends that twice. Left alone when the photo can fill the screen.
 */
export function trimSrcSet(srcSet: string | undefined, sizes: string): { srcSet: string | undefined; src?: string } {
  if (!srcSet) return { srcSet };
  const wide = sizes.split(",").map((part) => {
    const vw = /\(max-width:\s*(\d+)px\)\s+([\d.]+)vw\s*$/.exec(part.trim());
    if (vw) return (Number(vw[1]) * Number(vw[2])) / 100;
    const px = /(?:^|\s)([\d.]+)px\s*$/.exec(part.trim());
    return px ? Number(px[1]) : Infinity;
  });
  const need = Math.max(...wide) * 2;
  if (!Number.isFinite(need)) return { srcSet };
  const all = srcSet.split(", ").map((s) => ({ s, w: Number(/ (\d+)w$/.exec(s)?.[1]) }));
  if (all.some((x) => !x.w)) return { srcSet };
  const last = all.findIndex((x) => x.w >= need);
  const kept = last < 0 ? all : all.slice(0, last + 1);
  return { srcSet: kept.map((x) => x.s).join(", "), src: kept.at(-1)!.s.replace(/ \d+w$/, "") };
}
