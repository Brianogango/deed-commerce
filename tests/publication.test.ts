import { expect, it } from "vitest";
import { mockProducts } from "@/lib/erp/mock-data";
import { parseProductList } from "@/lib/erp/parse";
import { publishable } from "@/lib/grades";

it("enforces the grade guide and requires a successful inspection", () => {
  const p = structuredClone(parseProductList(mockProducts).find((item) => item.unit && item.departmentSlug === "laptops")!);
  const report = p.unit!.passport;
  for (const [grade, minimum] of [["A", 80], ["B", 70]] as const) {
    report.grade = grade;
    report.batteryHealthPct = minimum - 1;
    expect(publishable(p)).toBe(false);
    report.batteryHealthPct = minimum;
    expect(publishable(p)).toBe(true);
  }
  report.checks[0]!.passed = false;
  expect(publishable(p)).toBe(false);
  report.checks = [];
  expect(publishable(p)).toBe(false);
});
