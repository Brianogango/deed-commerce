import Link from "@/components/StoreLink";

import { breadcrumbLd } from "@/lib/structured-data";
import { localePath } from "@/lib/i18n/config";
import { getRequestLang } from "@/lib/i18n/request";

import { JsonLd } from "./JsonLd";

export interface Crumb {
  name: string;
  href: string;
}

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  const lang = getRequestLang();
  // A category named like its department ("Laptops · Laptops") is said once: the more specific link stays.
  const all = [{ name: lang === "sw" ? "Mwanzo" : "Home", href: "/" }, ...items].filter(
    (c, i, list) => i === list.length - 1 || c.name.trim().toLowerCase() !== list[i + 1]!.name.trim().toLowerCase(),
  );
  return (
    <>
      <nav aria-label={lang === "sw" ? "Njia" : "Breadcrumb"}>
        <ol className="breadcrumbs" style={{ listStyle: "none", padding: 0 }}>
          {all.map((c, i) => (
            <li key={c.href}>
              {i === all.length - 1 ? (
                <span aria-current="page">{c.name}</span>
              ) : (
                <>
                  <Link href={c.href}>{c.name}</Link>
                  <span aria-hidden="true"> · </span>
                </>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <JsonLd data={breadcrumbLd(all.map((c) => ({ ...c, href: localePath(lang, c.href) })))} />
    </>
  );
}
