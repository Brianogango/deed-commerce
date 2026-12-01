import { getImageProps } from "@/lib/image";
import { preload } from "react-dom";

import type { Product } from "@/lib/erp/types";

import { Icon } from "./Icon";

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
 * each screen needs (§14.3). Until the ERP has a photo, an icon stands in:
 * the store never borrows a photo from another listing.
 */
export function ProductImage({
  product,
  index = 0,
  sizes,
  priority,
}: {
  product: Product;
  index?: number;
  sizes: string;
  priority?: boolean;
}) {
  const img = product.images[index];
  if (!img) {
    return (
      <div className="ph" role="img" aria-label={`${product.name}: photo coming soon`}>
        <Icon name={DEPARTMENT_ICON[product.departmentSlug] ?? "box-open"} />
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
    priority,
    unoptimized: img.url.endsWith(".svg"),
    style: { width: "100%", height: "100%", objectFit: "contain" },
  });
  if (priority && props.srcSet) preload(props.src, { as: "image", imageSrcSet: props.srcSet, imageSizes: props.sizes, fetchPriority: "high" });
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...props} alt={props.alt} />;
}
