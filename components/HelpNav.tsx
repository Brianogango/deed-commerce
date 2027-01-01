import Link from "@/components/StoreLink";

import { getRequestLang } from "@/lib/i18n/request";

export const HELP_TOPICS = [
  { href: "/help/grades", label: "Renewed grades" },
  { href: "/guides", label: "Buying guides" },
  { href: "/help#warranty", label: "Warranty" },
  { href: "/help#returns", label: "Returns and refunds" },
  { href: "/help#collection", label: "Delivery and collection" },
  { href: "/help#paying", label: "Paying" },
  { href: "/business", label: "Business accounts" },
  { href: "/help#contact", label: "Contact us" },
];

const HELP_TOPICS_SW: Record<string, string> = {
  "/help/grades": "Madaraja",
  "/guides": "Miongozo ya kununua",
  "/help#warranty": "Dhamana",
  "/help#returns": "Kurudisha na kurejeshewa pesa",
  "/help#collection": "Usafirishaji na kuchukua",
  "/help#paying": "Malipo",
  "/business": "Akaunti za biashara",
  "/help#contact": "Wasiliana nasi",
};

export function HelpNav({ current }: { current?: string }) {
  const sw = getRequestLang() === "sw";
  return (
    <nav aria-label={sw ? "Mada za msaada" : "Help topics"}>
      <ul className="help-nav">
        {HELP_TOPICS.map((t) => (
          <li key={t.href}>
            <Link href={t.href} aria-current={current === t.href ? "page" : undefined}>
              {sw ? (HELP_TOPICS_SW[t.href] ?? t.label) : t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
