import Link from "next/link";

import { breadcrumbLd } from "@/lib/structured-data";

import { JsonLd } from "./JsonLd";

export interface Crumb {
  name: string;
  href: string;
}

export function Breadcrumbs({ items }: { items: Crumb[] }) {
  const all = [{ name: "Home", href: "/" }, ...items];
  return (
    <>
      <nav aria-label="Breadcrumb">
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
      <JsonLd data={breadcrumbLd(all)} />
    </>
  );
}
