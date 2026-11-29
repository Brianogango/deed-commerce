import type { Metadata } from "next";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { HelpNav } from "@/components/HelpNav";

export const metadata: Metadata = {
  title: "What our grades mean",
  description: "How Deed grades renewed laptops: battery health, screen, casing and keyboard for Grade A and Grade B, and the 6-month warranty on every grade.",
  alternates: { canonical: "/help/grades" },
};

// Published grade definitions (A1.19). Only Deed's bench test gives a grade (§3).
// TODO(content): add the Grade C definition once Deed has published it.
const ROWS = [
  { label: "Battery health", a: "80% or more", b: "70% or more" },
  { label: "Screen", a: "No marks or dead pixels", b: "Light marks, no dead pixels" },
  { label: "Casing", a: "Light wear only", b: "Visible scuffs or small dents" },
  { label: "Keyboard", a: "All keys like new", b: "All keys work; light shine" },
  { label: "Warranty", a: "6 months", b: "6 months" },
];

export default function GradesPage() {
  return (
    <div className="container">
      <Breadcrumbs items={[{ name: "Help", href: "/help" }, { name: "Renewed grades", href: "/help/grades" }]} />
      <div className="help-layout">
        <HelpNav current="/help/grades" />
        <div className="prose" style={{ maxWidth: 820 }}>
          <p className="eyebrow">Help · Renewed grades</p>
          <h1 className="t-h1" style={{ margin: "8px 0 20px" }}>
            What our grades mean
          </h1>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <td />
                  <th scope="col">
                    <span className="badge badge-grade-a">Grade A</span>
                  </th>
                  <th scope="col">
                    <span className="badge badge-grade">Grade B</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((r) => (
                  <tr key={r.label}>
                    <th scope="row">{r.label}</th>
                    <td>
                      <strong>{r.a}</strong>
                    </td>
                    <td>
                      <strong>{r.b}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="t-small t-muted" style={{ marginTop: 14 }}>
            Every unit is checked against these at quality assurance before release. If yours doesn&apos;t meet its grade, return it within 7 days.
          </p>
          <h2>How we test</h2>
          <p>
            Each renewed laptop goes through our bench test: battery and storage health, every port, key and hinge, the screen, camera, speakers and microphone, and a clean, licensed install. The results are
            published on the laptop&apos;s own page as its unit passport, with the technician&apos;s name and the date.
          </p>
          <p>
            Grades come only from our own bench test. Terms such as &ldquo;Ref&rdquo;, &ldquo;Refurb&rdquo; or &ldquo;Ex-UK&rdquo; from other sellers are never turned into Deed grades.
          </p>
        </div>
      </div>
    </div>
  );
}
