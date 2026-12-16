import type { Product } from "./erp/types";

const MIN_HEALTH = { A: 80, B: 70 } as const;

/** Keep the ERP grade intact. Suppress units until the workshop resolves exceptions. */
export function publishable(p: Product): boolean {
  if (p.mode !== "deed_renewed") return true;
  const report = p.unit?.passport;
  if (!report || !report.checks.length || !report.checks.every((check) => check.passed)) return false;
  if (p.departmentSlug !== "laptops" || report.grade === "C") return true;
  return report.batteryHealthPct >= MIN_HEALTH[report.grade] && report.batteryHealthPct <= 100;
}

/** Published grade definitions (A1.19). Only Deed's bench test gives a grade (§3). */
// TODO(content): add the Grade C definition once Deed has published it.
export const GRADE_ROWS = [
  { label: "Battery health", a: `${MIN_HEALTH.A}% or more`, b: `${MIN_HEALTH.B}% or more` },
  { label: "Screen", a: "No marks or dead pixels", b: "Light marks, no dead pixels" },
  { label: "Casing", a: "Light wear only", b: "Visible scuffs or small dents" },
  { label: "Keyboard", a: "All keys like new", b: "All keys work; light shine" },
  { label: "Warranty", a: "6 months", b: "6 months" },
];

export const BENCH_TEST =
  "battery and storage health, every port, key and hinge, the screen, camera, speakers and microphone, and a clean, licensed install";

export const GRADE_ROWS_SW = [
  { label: "Afya ya betri", a: `${MIN_HEALTH.A}% au zaidi`, b: `${MIN_HEALTH.B}% au zaidi` },
  { label: "Skrini", a: "Haina alama wala pikseli zilizokufa", b: "Alama ndogo, hakuna pikseli zilizokufa" },
  { label: "Kasha", a: "Uchakavu kidogo tu", b: "Mikwaruzo inayoonekana au mibonyeo midogo" },
  { label: "Kibodi", a: "Vitufe vyote kama vipya", b: "Vitufe vyote vinafanya kazi; ung'avu kidogo" },
  { label: "Dhamana", a: "Miezi 6", b: "Miezi 6" },
];
