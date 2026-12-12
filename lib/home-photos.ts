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
  power: photo("cat-power"),
};

/** A scene photo for each home-page line (lib/home-lines.ts); a line without one uses its department's. */
export const LINE_PHOTOS: Record<string, HomePhoto> = {
  power: DEPARTMENT_PHOTOS.power!,
  monitors: photo("line-monitors"),
  desktops: photo("line-desktops"),
  laptops: DEPARTMENT_PHOTOS.laptops!,
  accessories: DEPARTMENT_PHOTOS["parts-accessories"]!,
  storage: DEPARTMENT_PHOTOS["parts-accessories"]!,
  parts: DEPARTMENT_PHOTOS["parts-accessories"]!,
  printers: DEPARTMENT_PHOTOS["printers-scanners"]!,
  networking: DEPARTMENT_PHOTOS.networking!,
  cctv: DEPARTMENT_PHOTOS["cctv-security"]!,
  software: DEPARTMENT_PHOTOS.software!,
};

// The ERP names its own departments, so a slug may not match the ones above: match the slug or
// name by keyword too ("Computers & laptops", "Security cameras", "Printing"...). First match wins.
const DEPARTMENT_KEYWORDS: [RegExp, string][] = [
  [/service|support|repair|install/i, "it-services"],
  [/\bups\b|power|backup|inverter|surge|stabili[sz]er/i, "power"],
  [/cctv|camera|security|surveillance|alarm/i, "cctv-security"],
  [/print|scan|toner|\bink\b/i, "printers-scanners"],
  [/network|router|wi-?fi|switch/i, "networking"],
  [/software|licen[cs]e|microsoft|windows|antivirus/i, "software"],
  [/desktop|monitor|display|screen|\bpc\b|all-in-one/i, "desktops-monitors"],
  [/laptop|notebook|ultrabook|macbook|chromebook/i, "laptops"],
  [/accessor|\bparts?\b|memory|\bram\b|ssd|storage|charger|batter|keyboard|mouse|audio|headphone|bag/i, "parts-accessories"],
];

/** Which of the known departments above an ERP department is, by its slug or else by keywords in its slug or name. */
export function departmentKey(slug: string, name: string): string | undefined {
  if (DEPARTMENT_PHOTOS[slug]) return slug;
  const text = `${slug.replace(/-/g, " ")} ${name}`;
  return DEPARTMENT_KEYWORDS.find(([re]) => re.test(text))?.[1];
}

/** The scene photo for a department, by its slug, or else by keywords in its slug or name. */
export function departmentPhoto(slug: string, name: string): HomePhoto | undefined {
  const key = departmentKey(slug, name);
  return key ? DEPARTMENT_PHOTOS[key] : undefined;
}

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

/** The business landing page (/business): a team for the hero, one scene per portal feature. */
export const BUSINESS_PHOTOS = {
  hero: photo("biz", 1200, 800, "72% 50%"),
  approvals: photo("cat-it-services"),
  quotes: photo("idea-office", 1200, 801),
  credit: photo("need-business"),
  assets: photo("cat-laptops"),
  talk: photo("need-students"),
} as const;

/** The trade-in page's hero (/trade-in). */
export const TRADEIN_PHOTOS = { hero: photo("deals", 1200, 1500, "50% 55%") } as const;

/** The Lipa Pole Pole page's hero (/lipa-pole-pole): friends with laptops. */
export const PLAN_PHOTOS = { hero: photo("need-students", 1200, 800, "60% 40%") } as const;
