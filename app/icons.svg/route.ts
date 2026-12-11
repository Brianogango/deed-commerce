import { ICON_SPRITE } from "@/components/Icon";

/** Every store icon in one SVG sprite, kept by the browser for a year (components/Icon.tsx versions the address). */
export const dynamic = "force-static";

export function GET() {
  return new Response(ICON_SPRITE, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
