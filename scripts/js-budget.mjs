#!/usr/bin/env node
/**
 * Speed budget check (§17): JavaScript on first load ≤ 120 KB, measured as a
 * phone downloads it (brotli). Counts the scripts each page's own HTML loads
 * (not prefetches, not the nomodule polyfills modern browsers skip).
 *
 *   npm run build && npm start &   then   npm run budget
 *   BASE=https://staging.example npm run budget
 */
import { brotliCompressSync } from "node:zlib";

const base = process.env.BASE ?? "http://localhost:3000";
const budgetKb = Number(process.env.BUDGET_KB ?? 120);
const pages = (process.env.PAGES ?? "/,/c/laptops,/search?q=thinkpad,/deals,/cart,/help,/sw,/lipa-pole-pole,/trade-in,/xpress,/repairs,/xpress/apply,/parts?model=thinkpad-t14-gen1,/ai").split(",");

const sizes = new Map();
async function size(src) {
  if (!sizes.has(src)) {
    const res = await fetch(new URL(src, base));
    sizes.set(src, brotliCompressSync(Buffer.from(await res.arrayBuffer())).length);
  }
  return sizes.get(src);
}

// One product page of each kind, found from the listing so the check needs no fixed slugs.
const listing = await (await fetch(new URL("/c/laptops", base))).text();
for (const kind of ["renewed", "p"]) {
  const m = listing.match(new RegExp(`href="(/${kind}/[^"?#]+)"`));
  if (m) pages.push(m[1]);
}

let worst = 0;
let failed = false;
for (const path of pages) {
  const res = await fetch(new URL(path, base));
  const html = await res.text();
  const srcs = [...new Set([...html.matchAll(/<script([^>]*)src="([^"]+\.js)"([^>]*)>/g)].filter((m) => !/nomodule/i.test(m[1] + m[3])).map((m) => m[2]))];
  let total = 0;
  for (const s of srcs) total += await size(s);
  const kb = total / 1024;
  worst = Math.max(worst, kb);
  const over = kb > budgetKb;
  failed ||= over;
  console.log(`${over ? "✗" : "✓"} ${kb.toFixed(1).padStart(6)} KB  ${path}${res.status !== 200 ? ` (HTTP ${res.status})` : ""}`);
}
console.log(`worst ${worst.toFixed(1)} KB of ${budgetKb} KB`);
process.exit(failed ? 1 : 0);
