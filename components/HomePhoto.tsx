import { getImageProps } from "@/lib/image";
import type { HomePhoto as Photo } from "@/lib/home-photos";

/**
 * A scene-setting stock photo that fills its frame (object-fit: cover), served as AVIF/WebP at the
 * size each screen needs, with no client code (§17). Decorative: the text beside it says what it is.
 */
export function HomePhoto({ photo, sizes, className, priority }: { photo: Photo; sizes: string; className?: string; priority?: boolean }) {
  const { props } = getImageProps({
    src: photo.src,
    alt: "",
    width: photo.width,
    height: photo.height,
    sizes,
    // A priority photo is the page's main picture: fetched first, at high priority.
    ...(priority ? { priority: true, fetchPriority: "high" as const } : {}),
    style: { width: "100%", height: "100%", objectFit: "cover", objectPosition: photo.focus },
  });
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...props} alt="" aria-hidden="true" className={className} />;
}
