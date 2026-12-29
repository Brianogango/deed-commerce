import Link from "next/link";

import { AgentDenied } from "@/components/AgentDenied";
import { courseDue, progress } from "@/lib/academy";
import { courses } from "@/lib/store-content";
import { requireAgent } from "@/lib/agent-session";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

/** Training academy (A5.8): short courses; required ones gate new features. */
export default async function AcademyPage() {
  const { agent } = await requireAgent("/xpress/app/training");
  if (!agent) return <AgentDenied />;
  const done = await progress(agent.agentId);
  const now = Date.now();
  return (
    <div className="stack-3">
      <h1 className="t-h2">Academy</h1>
      <ul className="course-list">
        {(await courses()).map((c) => {
          const passed = done.has(c.id);
          const due = courseDue(c, agent.joinedAt);
          const late = !passed && due && due.getTime() < now;
          return (
            <li key={c.id} className="card">
              <span>
                <strong>{c.title}</strong>
                <span className="t-small t-muted">{[c.required ? "Required" : null, `${c.minutes} min`, c.isNew ? "new" : null].filter(Boolean).join(" · ")}</span>
              </span>
              {passed ? (
                <span className="status-chip tone-success">Done</span>
              ) : c.required && due ? (
                <Link href={`/xpress/app/training/${c.id}`} className={`status-chip ${late ? "tone-error" : "tone-warning"}`}>
                  {late ? "Overdue" : `Due ${due.toLocaleDateString("en-GB", { weekday: "short", timeZone: "Africa/Nairobi" })}`}
                </Link>
              ) : (
                <Link href={`/xpress/app/training/${c.id}`} className="btn btn-secondary btn-sm">
                  Start
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      <p className="t-small t-muted">Required courses unlock selling. Each ends with three quick questions.</p>
    </div>
  );
}
