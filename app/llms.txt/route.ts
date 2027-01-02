import { fillRules } from "@/lib/shop-rules";
import { loadStoreProfile } from "@/lib/store-profile";
import { renewedName } from "@/lib/page-title";
import { SERVICE_PAGES } from "@/lib/services";
import { connection } from "next/server";
import { activeCampaign, availability, currentPrice, productHref } from "@/lib/catalog";
import { getMenu, getProducts } from "@/lib/erp/client";
import { formatDate, formatKes } from "@/lib/format";
import { allGuides } from "@/lib/store-content";
import { absoluteUrl, site } from "@/lib/site";

// Refreshed at least hourly, and within seconds when the ERP signals a catalogue change (§17).

/**
 * /llms.txt: a plain summary of Deed for AI assistants, with every department
 * and every product on sale with its price, stock apart from order-in. Public data only (§10).
 */
export async function GET() {
  // Made on request, not at build, so the build needs no ERP; the catalogue fetch itself stays cached for an hour (lib/erp/client).
  await connection();
  const [menu, products] = await Promise.all([getMenu(), getProducts()]);
  await loadStoreProfile();
  const now = Date.now();
  const lines: string[] = [];

  lines.push(`# ${site.name}`);
  lines.push("");
  lines.push(`> ${site.description}`);
  lines.push("");
  lines.push("Key facts:");
  lines.push("- Location: Nairobi, Kenya. Collection the same day, or delivery.");
  lines.push("- Prices are in Kenyan shillings (KES) and exclude VAT. Customers who need VAT add 16% at checkout. Tax invoices through KRA eTIMS.");
  lines.push("- Deed-tested renewed laptops are sold as individual units. Each has a published unit passport: grade (A, B or C), battery health, storage health and every check passed.");
  lines.push("- Warranty: 6 months from Deed on renewed laptops; on new items, the warranty shown on the product page (from the manufacturer or from Deed), with claims handled by Deed.");
  lines.push(fillRules("- Returns: renewed laptops within {renewedDays} days for any reason; new sealed items within {newDays} days if unopened."));
  lines.push(`- Contact: ${site.email}, call or WhatsApp ${site.phoneDisplay}.`);
  lines.push("");
  lines.push("## Answers and buying guides");
  lines.push("");
  for (const g of await allGuides()) lines.push(`- [${g.question}](${absoluteUrl(`/guides/${g.slug}`)}): ${g.description}`);
  lines.push("");
  lines.push("## Departments");
  lines.push("");
  for (const d of menu.departments) {
    const url = d.kind === "services" ? absoluteUrl("/services") : absoluteUrl(`/c/${d.slug}`);
    lines.push(`- [${d.name}](${url}): ${d.blurb}${d.kind === "products" ? ` (${products.filter((p) => p.departmentSlug === d.slug && availability(p).collectToday).length} in stock now)` : ""}`);
  }

  for (const d of menu.departments.filter((x) => x.kind === "products")) {
    const sold = products.filter((p) => p.departmentSlug === d.slug && availability(p).orderable && currentPrice(p, now) > 0);
    const here = sold.filter((p) => availability(p).collectToday);
    // Kept apart, so an assistant never tells a shopper that something still to be ordered is on the shelf.
    for (const [heading, list] of [["in stock in Nairobi now", here], ["available to order, confirm stock and timing before travel", sold.filter((p) => !here.includes(p))]] as const) {
      if (!list.length) continue;
      lines.push("");
      lines.push(`## ${d.name}: ${heading}`);
      lines.push("");
      for (const p of list) {
        const c = activeCampaign(p, now);
        const price = c ? `${formatKes(currentPrice(p, now))} (deal until ${formatDate(c.endsAt)}, normally ${formatKes(c.referencePrice)})` : formatKes(currentPrice(p, now));
        const extra: string[] = [];
        if (p.unit) {
          const pp = p.unit.passport;
          extra.push(`renewed, Grade ${pp.grade}, battery ${pp.batteryHealthPct}%, ${pp.checks.filter((x) => x.passed).length}/${pp.checks.length} checks passed`);
        } else {
          extra.push(p.mode === "vendor_refurbished" ? "vendor-refurbished" : "new");
        }
        extra.push(availability(p).label);
        lines.push(`- [${p.unit ? renewedName(p) : p.name}](${absoluteUrl(productHref(p))}): ${price}; ${extra.join("; ")}`);
      }
    }
  }

  lines.push("");
  lines.push(`## More`);
  lines.push("");
  lines.push(`- [Grade guide](${absoluteUrl("/help/grades")})`);
  lines.push(`- [Help centre: warranty, returns, collection](${absoluteUrl("/help")})`);
  lines.push(`- [IT services and quotes](${absoluteUrl("/services")})`);
  for (const s of SERVICE_PAGES) lines.push(`- [${s.name}](${absoluteUrl(`/services/${s.slug}`)}): ${s.description}`);
  lines.push(`- [Business](${absoluteUrl("/business")})`);
  lines.push("");

  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
