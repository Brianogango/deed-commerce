import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { cardSrcSet, cardSrc, trimSrcSet } from "@/lib/card-image";
import { getImageProps } from "@/lib/image";

const url = "https://erp.deed.co.ke/api/public/v1/photos/a b.jpg?v=1";

describe("photos sized for where they show", () => {
  it("a card asks for the same files Next.js would, only the sizes a card can use", () => {
    const next = getImageProps({ src: "/x.jpg", alt: "", width: 800, height: 800, sizes: "(max-width: 900px) 50vw, 300px" }).props.srcSet!;
    for (const one of cardSrcSet("/x.jpg")!.split(", ")) expect(next.split(", ")).toContain(one);
    expect(cardSrc(url)).toContain(encodeURIComponent(url));
    expect(cardSrcSet("/illustrations/laptop-1.svg")).toBeUndefined();
  });
  it("keeps up to twice the widest place, and everything for a photo that fills the screen", () => {
    const all = [96, 384, 640, 750, 828, 1080, 1920, 3840].map((w) => `/i?w=${w} ${w}w`).join(", ");
    expect(trimSrcSet(all, "96px")).toEqual({ srcSet: "/i?w=96 96w, /i?w=384 384w", src: "/i?w=384" });
    expect(trimSrcSet(all, "(max-width: 900px) 46vw, 520px").srcSet).toMatch(/1080w$/);
    expect(trimSrcSet(all, "100vw")).toEqual({ srcSet: all });
    expect(trimSrcSet("/i 1x, /j 2x", "96px")).toEqual({ srcSet: "/i 1x, /j 2x" });
  });
});
