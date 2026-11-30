import type { Metadata } from "next";
import Link from "next/link";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Icon } from "@/components/Icon";
import { Planner } from "@/components/plans/Planner";
import { availability, currentPrice } from "@/lib/catalog";
import { getProducts } from "@/lib/erp/client";

export const metadata: Metadata = {
  title: "Lipa Pole Pole: save for a laptop",
  description: "Save for a tested laptop with Lipa Pole Pole: lock the specification, top up by M-Pesa whenever you can, and collect the day it's paid. No interest, no credit check.",
  alternates: { canonical: "/lipa-pole-pole" },
};

/**
 * Lipa Pole Pole (A1.18): save, then collect. Never shown as a monthly price
 * on a product (§14.6); the planner lives here.
 */
export default async function LipaPolePolePage({ searchParams }: PageProps<"/[lang]/lipa-pole-pole">) {
  const products = (await getProducts()).filter((p) => p.departmentSlug === "laptops" && availability(p).orderable);
  const options = products.map((p) => ({
    id: p.id,
    label: p.unit ? `${p.name.split(" — ")[0]} · Grade ${p.unit.passport.grade} · ${p.name.split(" — ")[1]}` : p.name,
    price: currentPrice(p),
  }));
  const initial = (await searchParams).product;

  return (
    <div className="container">
      <Breadcrumbs items={[{ name: "Lipa Pole Pole", href: "/lipa-pole-pole" }]} />
      <section className="split-hero">
        <div className="split-copy">
          <p className="eyebrow">Lipa Pole Pole</p>
          <h1 className="t-display lpp-title">
            Save for it.
            <br />
            <span className="t-cyan-text">Pay as you earn.</span>
          </h1>
          <p className="hero-sub">Pick the laptop, lock its spec and top up by M-Pesa whenever you can. Collect the day it&apos;s paid. No interest, no credit check.</p>
          <div className="action-row">
            <Link href={`/account/lipa-pole-pole/new${typeof initial === "string" ? `?product=${initial}` : ""}`} className="btn btn-secondary btn-lg">
              Start a plan
            </Link>
            <a href="#how" className="text-link">
              How it works ›
            </a>
          </div>
        </div>
        <Planner options={options} initialId={typeof initial === "string" ? initial : undefined} />
      </section>

      <section className="section" id="how" aria-labelledby="how-title">
        <p className="eyebrow">How it works</p>
        <h2 className="t-h2" id="how-title" style={{ margin: "8px 0 20px" }}>
          Save, then collect.
        </h2>
        <ul className="service-grid">
          <li className="card">
            <span className="dept-circle">
              <Icon name="laptop" />
            </span>
            <h3 className="t-h3">Lock a specification</h3>
            <p className="t-body2">You save toward a model, build and grade, not one machine. When it&apos;s paid, we allocate a tested unit that meets it.</p>
          </li>
          <li className="card">
            <span className="dept-circle">
              <Icon name="mobile-screen-button" />
            </span>
            <h3 className="t-h3">Top up any day</h3>
            <p className="t-body2">Pay by M-Pesa against your plan number, from KES 500. We send reminders by SMS on your schedule.</p>
          </li>
          <li className="card">
            <span className="dept-circle">
              <Icon name="tag" />
            </span>
            <h3 className="t-h3">Prices can only help you</h3>
            <p className="t-body2">If the price falls while you save, you pay the lower price. If it rises, you choose: top up, change product or get your savings back.</p>
          </li>
        </ul>
        <p className="notice notice-info" style={{ marginTop: 20 }}>
          <Icon name="shield-halved" />
          <span>Lipa Pole Pole is saving, not a loan: Deed never lends. Pay-later through a licensed financing partner may be offered separately, with the partner&apos;s terms shown before you accept.</span>
        </p>
      </section>
    </div>
  );
}
