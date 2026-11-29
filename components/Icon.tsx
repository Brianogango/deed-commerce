import type { IconDefinition } from "@fortawesome/free-solid-svg-icons";
import {
  faArrowLeft,
  faArrowRight,
  faArrowRightArrowLeft,
  faBars,
  faBatteryThreeQuarters,
  faCalendarDays,
  faCartShopping,
  faCheck,
  faChevronDown,
  faChevronLeft,
  faChevronRight,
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
} from "@fortawesome/free-solid-svg-icons";
import { faClock, faComment, faHeart, faUser } from "@fortawesome/free-regular-svg-icons";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";

/**
 * Font Awesome 6 Free, rendered as inline SVG on the server: only the icons
 * listed here are bundled and no icon script reaches the browser (§14.4, §17).
 * Solid by default; regular for account, heart and chat.
 */
const ICONS = {
  "arrow-left": faArrowLeft,
  "arrow-right": faArrowRight,
  "arrow-right-arrow-left": faArrowRightArrowLeft,
  bars: faBars,
  battery: faBatteryThreeQuarters,
  "box-open": faBoxOpen,
  building: faBuilding,
  "calendar-days": faCalendarDays,
  "cart-shopping": faCartShopping,
  check: faCheck,
  "chevron-down": faChevronDown,
  "chevron-left": faChevronLeft,
  "chevron-right": faChevronRight,
  clock: faClock,
  comment: faComment,
  "compact-disc": faCompactDisc,
  desktop: faDesktop,
  exclamation: faCircleExclamation,
  "hard-drive": faHardDrive,
  headset: faHeadset,
  heart: faHeart,
  house: faHouse,
  laptop: faLaptop,
  "location-dot": faLocationDot,
  "magnifying-glass": faMagnifyingGlass,
  memory: faMemory,
  "mobile-screen-button": faMobileScreenButton,
  "network-wired": faNetworkWired,
  print: faPrint,
  question: faQuestion,
  "rotate-left": faRotateLeft,
  "screwdriver-wrench": faScrewdriverWrench,
  "shield-halved": faShieldHalved,
  sliders: faSliders,
  star: faStar,
  store: faStore,
  "table-cells-large": faTableCellsLarge,
  tag: faTag,
  "truck-fast": faTruckFast,
  user: faUser,
  video: faVideo,
  whatsapp: faWhatsapp,
  xmark: faXmark,
} satisfies Record<string, IconDefinition>;

export type IconName = keyof typeof ICONS;

export function isIconName(name: string): name is IconName {
  return name in ICONS;
}

export function Icon({ name, className, title }: { name: IconName | string; className?: string; title?: string }) {
  const def = isIconName(name) ? ICONS[name] : ICONS.store;
  const [width, height, , , path] = def.icon;
  const paths = Array.isArray(path) ? path : [path];
  return (
    <svg
      className={`icon${className ? ` ${className}` : ""}`}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      {paths.map((d, i) => (
        <path key={i} d={d} fill="currentColor" />
      ))}
    </svg>
  );
}
