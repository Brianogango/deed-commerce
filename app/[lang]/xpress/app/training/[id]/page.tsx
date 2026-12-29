import { notFound } from "next/navigation";

import { AgentDenied } from "@/components/AgentDenied";
import { CourseQuiz } from "@/components/agent/CourseQuiz";
import { progress } from "@/lib/academy";
import { courses } from "@/lib/store-content";
import { requireAgent } from "@/lib/agent-session";

// Made for each visit: this page reads the visitor's cookies, session or filters. (Catalogue pages are cached; see app/[lang]/layout.tsx.)
export const dynamic = "force-dynamic";

export default async function CoursePage({ params }: PageProps<"/[lang]/xpress/app/training/[id]">) {
  const { id } = await params;
  const course = (await courses()).find((c) => c.id === id);
  if (!course) notFound();
  const { agent } = await requireAgent(`/xpress/app/training/${id}`);
  if (!agent) return <AgentDenied />;
  const passed = (await progress(agent.agentId)).has(id);
  return (
    <div className="stack-3">
      <p className="eyebrow">
        Academy · {course.minutes} min{course.required ? " · required" : ""}
      </p>
      <h1 className="t-h2">{course.title}</h1>
      <ol className="stack-3" style={{ paddingLeft: 18 }}>
        {course.lessons.map((l) => (
          <li key={l.title}>
            <strong>{l.title}</strong>
            <p className="t-body2">{l.text}</p>
          </li>
        ))}
      </ol>
      <CourseQuiz courseId={course.id} questions={course.quiz.map((q) => ({ q: q.q, options: q.options }))} passed={passed} />
    </div>
  );
}
