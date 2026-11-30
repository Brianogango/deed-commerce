import Link from "next/link";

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

export function HelpNav({ current }: { current?: string }) {
  return (
    <nav aria-label="Help topics">
      <ul className="help-nav">
        {HELP_TOPICS.map((t) => (
          <li key={t.href}>
            <Link href={t.href} aria-current={current === t.href ? "page" : undefined}>
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
