"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { quizAction } from "@/app/[lang]/xpress/app/agent-actions";

/** Three questions; the course is passed only when all are right. Answers are checked on the server. */
export function CourseQuiz({ courseId, questions, passed }: { courseId: string; questions: { q: string; options: string[] }[]; passed: boolean }) {
  const [answers, setAnswers] = useState<number[]>(() => questions.map(() => -1));
  const [wrong, setWrong] = useState<number[]>([]);
  const [done, setDone] = useState(passed);
  const [busy, start] = useTransition();
  if (done) {
    return (
      <div className="notice notice-success" role="status">
        <span>
          Passed. <Link href="/xpress/app/training">Back to the Academy</Link>
        </span>
      </div>
    );
  }
  return (
    <form
      className="card stack-3"
      style={{ padding: 18 }}
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await quizAction(courseId, answers);
          if (r.ok) setDone(true);
          else setWrong(r.wrong ?? []);
        });
      }}
    >
      <h2 className="t-h3">Check what you learned</h2>
      {questions.map((q, i) => (
        <fieldset key={q.q} className={`quiz-q${wrong.includes(i) ? " is-wrong" : ""}`}>
          <legend>
            {i + 1}. {q.q}
          </legend>
          {q.options.map((o, j) => (
            <label key={o} className="check-row">
              <input type="radio" name={`q${i}`} checked={answers[i] === j} onChange={() => setAnswers((a) => a.map((x, k) => (k === i ? j : x)))} /> {o}
            </label>
          ))}
          {wrong.includes(i) ? <span className="t-small" style={{ color: "var(--error)" }}>Not quite. Read the lesson again and try once more.</span> : null}
        </fieldset>
      ))}
      <button type="submit" className="btn btn-secondary btn-block" disabled={busy || answers.includes(-1)} aria-busy={busy}>
        {busy ? "Checking…" : "Submit answers"}
      </button>
    </form>
  );
}
