import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement, Fragment } from "react";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
const rawContent = vi.fn(async (): Promise<unknown> => null);
vi.mock("@/lib/erp/client", () => ({ getStoreContentRaw: () => rawContent() }));

import { allGuides, courses, gradeGuide, guideFromErp, textToNodes } from "@/lib/store-content";
import { COURSES } from "@/lib/academy";
import { GUIDES } from "@/lib/guides/content";

afterEach(() => rawContent.mockReset());

describe("ERP content with built-in fallbacks", () => {
  it("uses the built-in wording when the ERP has none", async () => {
    rawContent.mockResolvedValue(null);
    expect((await gradeGuide("en")).showC).toBe(false);
    expect((await gradeGuide("en")).rows[0]!.label).toBe("Battery health");
    expect(await courses()).toBe(COURSES);
    expect((await allGuides()).length).toBe(GUIDES.length);
  });

  it("shows Grade C only when the ERP publishes it, in the visitor's language", async () => {
    rawContent.mockResolvedValue({ grades: { showC: true, rows: [{ label: { en: "Screen", sw: "Skrini" }, a: { en: "A", sw: "A" }, b: { en: "B", sw: "B" }, c: { en: "Visible marks", sw: "Alama" } }] } });
    expect(await gradeGuide("sw")).toEqual({ rows: [{ label: "Skrini", a: "A", b: "B", c: "Alama" }], showC: true });
  });

  it("adds ERP guides after the built-in ones and never replaces one", async () => {
    rawContent.mockResolvedValue({ guides: [{ slug: "printers-for-small-offices", title: "Printers", body: "Answer.\n\n## Why\nBecause.\n\n- one\n- two", topic: "Business" }, { slug: GUIDES[0]!.slug, title: "Hijack", body: "x" }] });
    const all = await allGuides();
    expect(all.length).toBe(GUIDES.length + 1);
    expect(all.find((g) => g.slug === GUIDES[0]!.slug)!.title).toBe(GUIDES[0]!.title);
  });

  it("renders guide text safely as paragraphs, headings and lists", () => {
    const html = renderToStaticMarkup(createElement(Fragment, null, ...textToNodes("## Heading\nIntro <b>x</b>\n\n- one\n- two\n\nLast")));
    expect(html).toBe("<h2>Heading</h2><p>Intro &lt;b&gt;x&lt;/b&gt;</p><ul><li>one</li><li>two</li></ul><p>Last</p>");
    expect(guideFromErp({ slug: "../etc", title: "x", body: "y" })).toBeNull();
  });

  it("uses the ERP's published courses, dropping broken quiz questions", async () => {
    rawContent.mockResolvedValue({ courses: [{ id: "new-rules", title: "New rules", minutes: 4, required: true, dueDays: 7, lessons: [{ title: "L", text: "T" }], quiz: [{ q: "Q?", options: ["a", "b"], answer: 3 }, { q: "Q2?", options: ["a", "b"], answer: 0 }] }] });
    expect(await courses()).toEqual([{ id: "new-rules", title: "New rules", minutes: 4, required: true, dueDays: 7, lessons: [{ title: "L", text: "T" }], quiz: [{ q: "Q2?", options: ["a", "b"], answer: 0 }] }]);
  });
});
