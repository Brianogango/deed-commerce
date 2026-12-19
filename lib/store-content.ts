import "server-only";

import { createElement, Fragment, type ReactNode } from "react";

import { COURSES, type Course } from "./academy";
import { getStoreContentRaw } from "./erp/client";
import { GRADE_ROWS, GRADE_ROWS_SW } from "./grades";
import { GUIDES } from "./guides/content";
import type { Guide } from "./guides/types";
import type { Lang } from "./i18n";

/**
 * Wording staff own in the ERP (E-commerce › Content): the grade guide, extra buying guides
 * and the Deed Xpress courses. Each part falls back to the store's built-in wording when the
 * ERP has none, so the store never shows less than it did.
 */

export interface GradeRowView { label: string; a: string; b: string; c?: string }

const str = (v: unknown) => (typeof v === "string" ? v : "");
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const pick = (v: unknown, lang: Lang) => {
  const o = rec(v);
  return str(o[lang]) || str(o.en);
};

async function raw() {
  return rec(await getStoreContentRaw());
}

/** The grade guide's rows in this language, and whether Grade C is published. */
export async function gradeGuide(lang: Lang): Promise<{ rows: GradeRowView[]; showC: boolean }> {
  const g = rec((await raw()).grades);
  const rows = (Array.isArray(g.rows) ? g.rows : []).map((r) => {
    const x = rec(r);
    const c = pick(x.c, lang);
    return { label: pick(x.label, lang), a: pick(x.a, lang), b: pick(x.b, lang), ...(g.showC === true && c ? { c } : {}) };
  }).filter((r) => r.label && r.a && r.b);
  if (rows.length) return { rows, showC: g.showC === true && rows.every((r) => r.c) };
  return { rows: lang === "sw" ? GRADE_ROWS_SW : GRADE_ROWS, showC: false };
}

/** Plain text from the ERP to paragraphs, headings ("## ") and lists ("- "). React escapes the text. */
export function textToNodes(body: string): ReactNode[] {
  const out: ReactNode[] = [];
  body.split(/\n\s*\n/).forEach((block, i) => {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return;
    if (lines[0]!.startsWith("## ")) {
      out.push(createElement("h2", { key: `h${i}` }, lines[0]!.slice(3)));
      if (lines.length > 1) out.push(createElement("p", { key: `p${i}` }, lines.slice(1).join(" ")));
    } else if (lines.every((l) => l.startsWith("- "))) {
      out.push(createElement("ul", { key: `u${i}` }, lines.map((l, k) => createElement("li", { key: k }, l.slice(2)))));
    } else out.push(createElement("p", { key: `p${i}` }, lines.join(" ")));
  });
  return out;
}

const TOPICS = ["Laptops", "Business", "Security", "Renewed"] as const;

/** ERP guides in the store's guide shape: the first paragraph is the short answer, the rest the body. */
export function guideFromErp(v: unknown): Guide | null {
  const x = rec(v);
  const slug = str(x.slug);
  const title = str(x.title);
  const body = str(x.body);
  if (!/^[a-z0-9-]{1,80}$/.test(slug) || !title || !body) return null;
  const [first = "", ...rest] = body.split(/\n\s*\n/);
  const restNodes = textToNodes(rest.join("\n\n"));
  return {
    slug,
    title,
    question: str(x.question) || title,
    description: str(x.description),
    topic: (TOPICS as readonly string[]).includes(str(x.topic)) ? (str(x.topic) as Guide["topic"]) : "Laptops",
    updated: str(x.updatedAt) || new Date(0).toISOString(),
    answer: () => first.replace(/^##\s+/, "").replace(/\n/g, " "),
    body: () => createElement(Fragment, null, ...restNodes),
    faqs: () => [],
  };
}

/** Every guide: the built-in ones (they quote live prices) and those written in the ERP, built-in first. */
export async function allGuides(): Promise<Guide[]> {
  const items = (await raw()).guides;
  const extra = (Array.isArray(items) ? items : []).map(guideFromErp).filter((g): g is Guide => Boolean(g));
  const builtIn = new Set(GUIDES.map((g) => g.slug));
  return [...GUIDES, ...extra.filter((g) => !builtIn.has(g.slug))];
}

export async function guideFor(slug: string): Promise<Guide | undefined> {
  return (await allGuides()).find((g) => g.slug === slug);
}

/** The Xpress courses: the ERP's published list when it has one, else the built-in courses. */
export async function courses(): Promise<Course[]> {
  const items = (await raw()).courses;
  const list = (Array.isArray(items) ? items : []).flatMap((v): Course[] => {
    const x = rec(v);
    const id = str(x.id);
    const lessons = (Array.isArray(x.lessons) ? x.lessons : []).map((l) => ({ title: str(rec(l).title), text: str(rec(l).text) })).filter((l) => l.title && l.text);
    const quiz = (Array.isArray(x.quiz) ? x.quiz : []).flatMap((q) => {
      const y = rec(q);
      const options = (Array.isArray(y.options) ? y.options : []).map(str).filter(Boolean);
      const answer = Number(y.answer);
      return str(y.q) && options.length >= 2 && Number.isInteger(answer) && answer >= 0 && answer < options.length ? [{ q: str(y.q), options, answer }] : [];
    });
    if (!/^[a-z0-9-]{1,80}$/.test(id) || !str(x.title) || !lessons.length || !quiz.length) return [];
    const dueDays = Number(x.dueDays);
    return [{ id, title: str(x.title), minutes: Math.max(1, Number(x.minutes) || 5), required: x.required === true, ...(Number.isInteger(dueDays) && dueDays > 0 ? { dueDays } : {}), lessons, quiz }];
  });
  return list.length ? list : COURSES;
}
