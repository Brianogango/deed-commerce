import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// Store pages are either CACHED (made once, served to every visitor) or made PER VISIT.
// A cached page must not read the visitor's cookies, session or the address's query: in
// production that is an error on the page, not a slow page. So every page under app/[lang]
// either says `export const dynamic = "force-dynamic"` or is on the short list below.

const ROOT = join(__dirname, "..", "app", "[lang]");

/** The pages every visitor sees the same. Adding one here is a decision: check it reads nothing about the visitor. */
const CACHED = [
  "page.tsx",
  "bulk-laptops/page.tsx",
  "business/page.tsx",
  "c/[department]/page.tsx",
  "deals/page.tsx",
  "computer-shop-nairobi/page.tsx",
  "guides/[slug]/page.tsx",
  "guides/page.tsx",
  "help/grades/page.tsx",
  "help/page.tsx",
  "laptops-under-20000/page.tsx",
  "laptops-under-30000/page.tsx",
  "p/[slug]/page.tsx",
  "student-laptops/page.tsx",
  "privacy/page.tsx",
  "renewed/[slug]/page.tsx",
  "repairs/page.tsx",
  "services/[service]/page.tsx",
  "services/page.tsx",
  "terms/page.tsx",
  "warranty/page.tsx",
];

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return pages(full);
    return name === "page.tsx" ? [relative(ROOT, full).split("\\").join("/")] : [];
  });
}
const all = pages(ROOT).sort();
const perVisit = (file: string) => /^export const dynamic = "force-dynamic";$/m.test(readFileSync(join(ROOT, file), "utf8"));

describe("store pages: cached or per visit", () => {
  it("every page that is not on the cached list is made per visit", () => {
    const unmarked = all.filter((f) => !CACHED.includes(f) && !perVisit(f));
    expect(unmarked, "add `export const dynamic = \"force-dynamic\"` to these pages, or put them on the cached list after checking them").toEqual([]);
  });

  it("the cached list names real pages, and none of them is also marked per visit", () => {
    expect(CACHED.filter((f) => !all.includes(f))).toEqual([]);
    expect(CACHED.filter(perVisit)).toEqual([]);
  });

  it("a cached page reads nothing about the visitor", () => {
    const VISITOR = /\bsearchParams\b|\bcookies\(|\bheaders\(|\bgetSession\b|\brequireSession\b|\bloadCart\b|\bcartCount\b|\bgetBizSession\b|\bdraftMode\(/;
    const offenders = CACHED.filter((f) => VISITOR.test(readFileSync(join(ROOT, f), "utf8")));
    expect(offenders).toEqual([]);
    // The department page's shared view takes its filters as a value; it must not reach for the query itself.
    expect(VISITOR.test(readFileSync(join(ROOT, "..", "..", "components", "DepartmentView.tsx"), "utf8"))).toBe(false);
  });

  it("the layout no longer makes every page per visit, and still needs no ERP at build", () => {
    const layout = readFileSync(join(ROOT, "layout.tsx"), "utf8");
    expect(/^export const dynamic\b/m.test(layout)).toBe(false);
    expect(layout).toMatch(/export function generateStaticParams\(\) \{\s*return \[\];\s*\}/);
  });

  it("the filtered department page exists and is per visit", () => {
    expect(all).toContain("cq/[department]/page.tsx");
    expect(perVisit("cq/[department]/page.tsx")).toBe(true);
  });
});
