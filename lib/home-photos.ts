/**
 * Stock photos for the home page's category tiles, "Laptops by need", workspace ideas and panels.
 * They set the scene only: a product is always shown with its own photo from the ERP (§14.3), so
 * none of these stands in for a listing. Files are in public/scenes/, credits in public/scenes/CREDITS.md
 * (all free to use under the Unsplash License). A department the ERP adds later without a photo
 * here falls back to its best-selling product's photo, then to its icon.
 */
export interface HomePhoto {
  src: string;
  width: number;
  height: number;
  /** Where the subject sits, for object-position when the frame crops it. */
  focus?: string;
}

const photo = (name: string, width = 1200, height = 800, focus?: string): HomePhoto => ({ src: `/scenes/${name}.jpg`, width, height, focus });

export const DEPARTMENT_PHOTOS: Record<string, HomePhoto> = {
  laptops: photo("cat-laptops"),
  "desktops-monitors": photo("cat-desktops-monitors", 1200, 801),
  "printers-scanners": photo("cat-printers-scanners"),
  "cctv-security": photo("cat-cctv-security", 1200, 807),
  networking: photo("cat-networking"),
  software: photo("cat-software", 1200, 799),
  "parts-accessories": photo("cat-parts-accessories", 1200, 805),
  "it-services": photo("cat-it-services"),
};

export const NEED_PHOTOS = {
  students: photo("need-students"),
  business: photo("need-business"),
  performance: photo("need-performance"),
} as const;

export const IDEA_PHOTOS = {
  student: photo("idea-student"),
  office: photo("idea-office", 1200, 801),
  cctv: photo("idea-cctv", 1200, 900),
  network: photo("idea-network"),
} as const;

export const PANEL_PHOTOS = {
  deals: photo("deals", 1200, 1500),
  business: photo("biz"),
} as const;
