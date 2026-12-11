import { getImageProps } from "@/lib/image";
import type { CampaignPoster as Poster } from "@/lib/erp/client";

/**
 * A poster the ERP made for a campaign. With a phone version, phones get that one;
 * everything else gets the main image. Never cropped.
 */
export function CampaignPoster({ image, phone, alt, sizes, className, priority }: { image: Poster; phone?: Poster; alt: string; sizes: string; className?: string; priority?: boolean }) {
  const common = { alt, sizes, ...(priority ? { priority: true, fetchPriority: "high" as const } : {}) };
  const { props } = getImageProps({ ...common, src: image.url, width: image.width, height: image.height });
  const small = phone ? getImageProps({ ...common, src: phone.url, width: phone.width, height: phone.height }).props : undefined;
  return (
    <picture>
      {small ? <source media="(max-width: 700px)" srcSet={small.srcSet} sizes={small.sizes} width={phone!.width} height={phone!.height} /> : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...props} alt={alt} className={className} />
    </picture>
  );
}
