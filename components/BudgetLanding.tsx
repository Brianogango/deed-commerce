import type { Metadata } from "next";
import Link from "@/components/StoreLink";

import { currentPrice, oneCardPerModel } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";
import { formatKes } from "@/lib/format";
import { NEED_PHOTOS, PANEL_PHOTOS } from "@/lib/home-photos";
import { asLang, pageMeta } from "@/lib/i18n";
import { landingInSearch, laptopsForSale, laptopsUpTo, modelCount, modelRows } from "@/lib/landing";
import { storeFaqs } from "@/lib/landing-faqs";
import { missingKeyboard } from "@/lib/listing-details";

import { LandingFaqs, LandingHero, LandingMore, ModelTable, RENEWED_PROOF } from "./Landing";
import { ProductGrid } from "./ProductCard";

type Max = 20_000 | 30_000;
const pathOf = (max: Max) => `/laptops-under-${max}` as const;

export async function budgetMetadata(max: Max, langParam: string): Promise<Metadata> {
  const products = await getProducts();
  const meta = pageMeta(asLang(langParam), pathOf(max));
  return {
    title: `Laptops under KES ${max.toLocaleString("en-KE")} in Kenya`,
    description: `Laptops you can buy today for KES ${max.toLocaleString("en-KE")} or less, each tested at our Nairobi shop, with its measured battery health, grade and price. 6-month warranty, delivery across Kenya.`,
    ...meta,
    ...(landingInSearch(pathOf(max), products) ? {} : { robots: { index: false, follow: true } }),
  };
}

export async function BudgetLanding({ max }: { max: Max }) {
  const [products, faq] = await Promise.all([getProducts(), storeFaqs()]);
  const now = Date.now();
  const list = laptopsUpTo(products, max, now);
  const whole = list.filter((p) => !missingKeyboard(p.name));
  const next = laptopsForSale(products, now).filter((p) => currentPrice(p, now) > max && p.mode === "deed_renewed");
  const nextCards = oneCardPerModel(next, now).slice(0, 4);
  const budget = `KES ${max.toLocaleString("en-KE")}`;
  const rows = modelRows(list.length && modelCount(list) > 1 ? list : [...list, ...next.slice(0, 40)], now);
  const models = modelCount(list);
  const low = list[0];
  return (
    <div className="container">
      <LandingHero
        crumb={`Laptops under ${budget}`}
        path={pathOf(max)}
        eyebrow="Laptops by budget"
        title={`Laptops under ${budget}`}
        sub={low ? `${list.length === 1 ? `One laptop in stock at this price today, and the closest ones just above it. Every` : `${list.length} laptops in stock today, from ${formatKes(currentPrice(low, now))}. Every`} refurbished one is tested in our workshop, and its page shows its own battery health and results.` : `Nothing at this price today. The closest are below.`}
        photo={max === 20_000 ? PANEL_PHOTOS.deals : NEED_PHOTOS.business}
        proof={RENEWED_PROOF}
        cta={{ href: "#laptops", label: "See the laptops" }}
        second={{ href: "/lipa-pole-pole", label: "Save up with Lipa Pole Pole" }}
      />
      {list.length ? (
        <section className="section" id="laptops" aria-labelledby="list-title">
          <h2 className="t-h2" id="list-title" style={{ marginBottom: 16 }}>
            In stock under {budget}
          </h2>
          <ProductGrid products={oneCardPerModel(list, now)} now={now} />
        </section>
      ) : null}
      {(models < 3 || !whole.length) && nextCards.length ? (
        <section className="section" id={list.length ? undefined : "laptops"} aria-labelledby="next-title">
          <h2 className="t-h2" id="next-title" style={{ marginBottom: 16 }}>
            Just above {budget}
          </h2>
          <ProductGrid products={nextCards} now={now} />
        </section>
      ) : null}
      <ModelTable rows={rows} title="Compare them side by side" />
      <section className="section guide prose" aria-labelledby="advice">
        <h2 id="advice">What {budget} should get you</h2>
        {max === 20_000 ? (
          <>
            <p>
              At this price you&apos;re looking at older business laptops. They can still handle documents, browsing and email, but check three things before you pay, here or anywhere else.
            </p>
            <ul>
              <li>
                <strong>An SSD, not a hard disk.</strong> It makes more difference to an older laptop&apos;s speed than the processor does.
              </li>
              <li>
                <strong>Battery health as a number.</strong> Ask for the measured figure. &quot;Battery is okay&quot; isn&apos;t one. Ours is on every laptop&apos;s page.
              </li>
              <li>
                <strong>Nothing missing.</strong> Keyboard, charger and working ports. If something is missing, the listing should say so, as ours do.
              </li>
            </ul>
            <p>
              If you can stretch a little, a newer processor and a stronger battery usually last longer than the saving. See <Link href="/laptops-under-30000">laptops under KES 30,000</Link>.
            </p>
          </>
        ) : (
          <>
            <p>
              This is where refurbished business laptops make the most sense: machines built for office use, with an SSD and enough memory for everyday work.
            </p>
            <ul>
              <li>
                <strong>Processor:</strong> an Intel Core i5 from the 8th generation on, or an AMD Ryzen 5 PRO 4000, runs Office, video calls and many browser tabs comfortably, and both can run Windows 11.
              </li>
              <li>
                <strong>Memory:</strong> 8 GB is enough for most people. Choose 16 GB for programming or design work.
              </li>
              <li>
                <strong>Grade:</strong> Grade A looks cleaner and has a battery at 80% or more. Grade B has visible wear and costs less. <Link href="/help/grades">What the grades mean</Link>
              </li>
            </ul>
          </>
        )}
      </section>
      <LandingFaqs
        faqs={[
          { q: `Which is the cheapest laptop you have today?`, a: low ? `The ${modelRows([low], now)[0]!.name} at ${formatKes(currentPrice(low, now))}, excluding VAT${missingKeyboard(low.name) ? ". It has no keyboard, so you would need to add one" : ""}.${missingKeyboard(low.name) && whole[0] ? ` The cheapest complete laptop is the ${modelRows([whole[0]], now)[0]!.name} at ${formatKes(currentPrice(whole[0], now))}.` : missingKeyboard(low.name) && next[0] ? ` The cheapest complete laptop is the ${modelRows([next[0]], now)[0]!.name} at ${formatKes(currentPrice(next[0], now))}.` : ""}` : `Nothing is under ${budget} today.${next[0] ? ` The closest is the ${modelRows([next[0]], now)[0]!.name} at ${formatKes(currentPrice(next[0], now))}, excluding VAT.` : ""}` },
          faq.reliable,
          faq.pay,
          faq.delivery,
          faq.returns,
          faq.tradeIn,
        ]}
      />
      <LandingMore current={pathOf(max)} />
    </div>
  );
}
