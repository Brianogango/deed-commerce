import { createHash } from "node:crypto";

import type { IconDefinition } from "@fortawesome/free-solid-svg-icons";
import {
  faArrowLeft,
  faPhone,
  faBolt,
  faBriefcase,
  faComputerMouse,
  faDroplet,
  faFileWord,
  faKeyboard,
  faPlug,
  faArrowRight,
  faArrowRightArrowLeft,
  faBars,
  faBatteryThreeQuarters,
  faCalendarDays,
  faPiggyBank,
  faCartShopping,
  faBell,
  faCheck,
  faChevronDown,
  faChevronLeft,
  faChevronRight,
  faPause,
  faPlay,
  faCircleExclamation,
  faCompactDisc,
  faDesktop,
  faHardDrive,
  faHeadset,
  faLaptop,
  faLocationDot,
  faMagnifyingGlass,
  faMemory,
  faMobileScreenButton,
  faNetworkWired,
  faPrint,
  faQuestion,
  faRecycle,
  faRotateLeft,
  faScrewdriverWrench,
  faShieldHalved,
  faStar,
  faStore,
  faTag,
  faTruckFast,
  faVideo,
  faXmark,
  faBoxOpen,
  faBuilding,
  faHouse,
  faTableCellsLarge,
  faSliders,
  faCreditCard,
  faWallet,
  faGraduationCap,
  faUserPlus,
  faLink,
  faHeart as faHeartSolid,
  faScaleBalanced,
  faBatteryFull,
  faHeadphones,
  faMicrochip,
  faCircleCheck,
  faFileInvoice,
  faFileLines,
  faPlus,
  faMinus,
  faTrashCan,
  faDownload,
  faListUl,
  faUsers,
  faWandMagicSparkles,
} from "@fortawesome/free-solid-svg-icons";
import { faClock, faComment, faEnvelope, faHeart, faStar as faStarRegular, faUser } from "@fortawesome/free-regular-svg-icons";
import { faFacebookF, faInstagram, faLinkedinIn, faTelegram, faTiktok, faWhatsapp, faXTwitter, faYoutube } from "@fortawesome/free-brands-svg-icons";

/**
 * Font Awesome 6 Free. Only the icons listed here are bundled and no icon script reaches the browser (§14.4, §17).
 * Solid by default; regular for account, heart and chat.
 *
 * Speed (§17): every icon's drawing lives once in /icons.svg, a sprite the phone downloads once and keeps; a page
 * only says which one to show (<use href="/icons.svg?v=…#name">). Drawing each icon inline put ~160 copies of 30
 * drawings in the home page, twice over (HTML and the page data), on every visit. The ?v= part changes when the
 * icon set does, so a phone never keeps a stale sprite. (A <link rel="preload"> for it isn't used: browsers
 * fetch <use> sprites in a mode a preload can't match, so it would download twice.)
 */
const ICONS = {
  "arrow-left": faArrowLeft,
  "arrow-right": faArrowRight,
  "arrow-right-arrow-left": faArrowRightArrowLeft,
  bars: faBars,
  battery: faBatteryThreeQuarters,
  "battery-full": faBatteryFull,
  headphones: faHeadphones,
  microchip: faMicrochip,
  "box-open": faBoxOpen,
  building: faBuilding,
  "calendar-days": faCalendarDays,
  "piggy-bank": faPiggyBank,
  "cart-shopping": faCartShopping,
  bell: faBell,
  check: faCheck,
  "chevron-down": faChevronDown,
  "chevron-left": faChevronLeft,
  "chevron-right": faChevronRight,
  pause: faPause,
  play: faPlay,
  clock: faClock,
  comment: faComment,
  "compact-disc": faCompactDisc,
  "credit-card": faCreditCard,
  desktop: faDesktop,
  exclamation: faCircleExclamation,
  "graduation-cap": faGraduationCap,
  "hard-drive": faHardDrive,
  bolt: faBolt,
  briefcase: faBriefcase,
  "computer-mouse": faComputerMouse,
  droplet: faDroplet,
  "file-word": faFileWord,
  keyboard: faKeyboard,
  plug: faPlug,
  headset: faHeadset,
  heart: faHeart,
  "heart-solid": faHeartSolid,
  "scale-balanced": faScaleBalanced,
  house: faHouse,
  laptop: faLaptop,
  link: faLink,
  "location-dot": faLocationDot,
  "magnifying-glass": faMagnifyingGlass,
  memory: faMemory,
  "mobile-screen-button": faMobileScreenButton,
  "network-wired": faNetworkWired,
  print: faPrint,
  question: faQuestion,
  recycle: faRecycle,
  "rotate-left": faRotateLeft,
  "screwdriver-wrench": faScrewdriverWrench,
  "shield-halved": faShieldHalved,
  sliders: faSliders,
  star: faStar,
  "star-empty": faStarRegular,
  store: faStore,
  "table-cells-large": faTableCellsLarge,
  tag: faTag,
  "truck-fast": faTruckFast,
  user: faUser,
  "user-plus": faUserPlus,
  video: faVideo,
  wallet: faWallet,
  phone: faPhone,
  envelope: faEnvelope,
  whatsapp: faWhatsapp,
  instagram: faInstagram,
  tiktok: faTiktok,
  facebook: faFacebookF,
  x: faXTwitter,
  linkedin: faLinkedinIn,
  youtube: faYoutube,
  telegram: faTelegram,
  xmark: faXmark,
  plus: faPlus,
  minus: faMinus,
  trash: faTrashCan,
  download: faDownload,
  list: faListUl,
  "circle-check": faCircleCheck,
  "file-lines": faFileLines,
  "file-invoice": faFileInvoice,
  users: faUsers,
  sparkles: faWandMagicSparkles,
} satisfies Record<string, IconDefinition>;

export type IconName = keyof typeof ICONS;

export function isIconName(name: string): name is IconName {
  return name in ICONS;
}

function symbol(name: string, def: IconDefinition): string {
  const [width, height, , , path] = def.icon;
  const paths = (Array.isArray(path) ? path : [path]).map((d) => `<path d="${d}" fill="currentColor"/>`).join("");
  return `<symbol id="${name}" viewBox="0 0 ${width} ${height}">${paths}</symbol>`;
}

/** The sprite served at /icons.svg (app/icons.svg/route.ts). */
export const ICON_SPRITE = `<svg xmlns="http://www.w3.org/2000/svg">${Object.entries(ICONS)
  .map(([name, def]) => symbol(name, def))
  .join("")}</svg>`;

/** Changes whenever an icon is added or changed, so browsers fetch the new sprite. */
export const ICON_SPRITE_URL = `/icons.svg?v=${createHash("sha256").update(ICON_SPRITE).digest("hex").slice(0, 10)}`;

/** The icon as it is drawn: unknown names show the store front. */
export function iconOf(name: string): { icon: IconName; w: number } {
  const icon: IconName = isIconName(name) ? name : "store";
  return { icon, w: ICONS[icon].icon[0] };
}

export function Icon({ name, className, title }: { name: IconName | string; className?: string; title?: string }) {
  const key: IconName = isIconName(name) ? name : "store";
  const [width, height] = ICONS[key].icon;
  return (
    <svg
      className={`icon${className ? ` ${className}` : ""}`}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <use href={`${ICON_SPRITE_URL}#${key}`} />
    </svg>
  );
}
