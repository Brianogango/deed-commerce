import { trimSrcSet } from "@/lib/card-image";
import { getImageProps } from "@/lib/image";
import { preload } from "react-dom";

import type { Product } from "@/lib/erp/types";
import { displayImages, isStandin, placeholderIcon } from "@/lib/standin";

import { Icon } from "./Icon";

/** Shown when a product has neither photo nor drawing. */
export const noPhotoIcon = (product: Product): string => placeholderIcon(product) ?? DEPARTMENT_ICON[product.departmentSlug] ?? "box-open";

const DEPARTMENT_ICON: Record<string, string> = {
  laptops: "laptop",
  "desktops-monitors": "desktop",
  "printers-scanners": "print",
  "cctv-security": "video",
  networking: "network-wired",
  software: "compact-disc",
  "parts-accessories": "memory",
};

/**
 * Product photo on an off-white well, 5:4, served as AVIF/WebP at the size
 * each screen needs (§14.3). Until the ERP has enough photos, labelled
 * illustrations fill in (lib/standin.ts): the store never borrows a photo
 * from another listing.
 */
export function ProductImage({
  product,
  index = 0,
  sizes,
  priority,
  photosOnly,
}: {
  product: Product;
  index?: number;
  sizes: string;
  /**
   * true: this is the page's main picture (largest paint), fetched first at high priority.
   * "eager": on screen at load (first cards of a grid) but not the main picture: loaded straight away,
   * at normal priority, so it doesn't compete with the main one on a slow phone connection.
   */
  priority?: boolean | "eager";
  /** Real photos only, never a stand-in drawing (for tiny thumbnails, where the drawing can't be read). */
  photosOnly?: boolean;
}) {
  const img = (photosOnly ? product.images.filter((i) => !isStandin(i)) : displayImages(product))[index];
  if (!img) {
    return (
      <div className="ph" role="img" aria-label={`${product.name}: photo coming soon`}>
        <Icon name={noPhotoIcon(product)} />
      </div>
    );
  }
  // getImageProps gives the same optimised AVIF/WebP srcset as <Image>, without shipping its client code (§17).
  const { props } = getImageProps({
    src: img.url,
    alt: img.alt || product.name,
    width: img.width,
    height: img.height,
    sizes,
    ...(priority === true ? { priority: true, fetchPriority: "high" as const } : priority === "eager" ? { loading: "eager" as const } : {}),
    unoptimized: img.url.endsWith(".svg"),
    style: { width: "100%", height: "100%", objectFit: "contain" },
  });
  const trimmed = trimSrcSet(props.srcSet, sizes);
  if (trimmed.src) Object.assign(props, trimmed);
  if (priority === true) preload(props.src, { as: "image", fetchPriority: "high", ...(props.srcSet ? { imageSrcSet: props.srcSet, imageSizes: props.sizes } : {}) });
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...props} alt={props.alt} />;
}
