import type { IconDefinition } from "@fortawesome/free-solid-svg-icons";
import {
  faArrowLeft,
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
  faListUl,
  faUsers,
} from "@fortawesome/free-solid-svg-icons";
import { faClock, faComment, faHeart, faStar as faStarRegular, faUser } from "@fortawesome/free-regular-svg-icons";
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
  "battery-full": faBatteryFull,
  headphones: faHeadphones,
  microchip: faMicrochip,
  "box-open": faBoxOpen,
  building: faBuilding,
  "calendar-days": faCalendarDays,
  "piggy-bank": faPiggyBank,
  "cart-shopping": faCartShopping,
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
  whatsapp: faWhatsapp,
  xmark: faXmark,
  plus: faPlus,
  list: faListUl,
  "circle-check": faCircleCheck,
  "file-lines": faFileLines,
  "file-invoice": faFileInvoice,
  users: faUsers,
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
