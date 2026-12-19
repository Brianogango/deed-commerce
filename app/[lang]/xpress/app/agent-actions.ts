"use server";

import { revalidateStore } from "@/lib/revalidate";
import { redirect } from "next/navigation";

import { sellUnlocked, submitQuiz } from "@/lib/academy";
import { courses } from "@/lib/store-content";
import { addLead, mockRunPayout, sendPaymentLink } from "@/lib/agent-app";
import { requireAgent } from "@/lib/agent-session";
import { maskPhone } from "@/lib/auth/tokens";
import { normaliseKenyanPhone } from "@/lib/phone";

async function agentOrBounce(next: string) {
  const { session, agent } = await requireAgent(next);
  if (!agent) redirect("/xpress/app");
  return { session, agent };
}

export async function sendLinkAction(lines: { productId: string; quantity: number }[], customerPhone: string): Promise<{ ok?: string; error?: string }> {
  const { session, agent } = await agentOrBounce("/xpress/app/sell");
  // A5.8: Sell opens once the required courses are passed.
  if (!(await sellUnlocked(agent.agentId)).ok) return { error: "Finish your required courses in the Academy to start selling." };
  const r = await sendPaymentLink(agent, session.customer.phone, customerPhone, Array.isArray(lines) ? lines : []);
  if (!r.ok) return { error: r.error };
  const phone = normaliseKenyanPhone(customerPhone)!;
  return { ok: `Payment link sent to ${maskPhone(phone)}. You earn KES ${r.commission.toLocaleString("en-KE")} once they've collected and the return window closes.` };
}

export interface LeadFormState {
  error?: string;
  values?: Record<string, string>;
}

export async function addLeadAction(_prev: LeadFormState, form: FormData): Promise<LeadFormState> {
  const { agent } = await agentOrBounce("/xpress/app/leads");
  const v = (k: string, max = 200) => String(form.get(k) ?? "").slice(0, max);
  const values = { kind: v("kind", 20), title: v("title", 80), detail: v("detail", 500), customerName: v("customerName", 80), customerPhone: v("customerPhone", 30) };
  const r = await addLead(agent, { ...values, consent: form.get("consent") === "on" });
  if (!r.ok) return { error: r.error, values };
  revalidateStore("/xpress/app/leads");
  redirect("/xpress/app/leads?added=1");
}

export async function quizAction(courseId: string, answers: number[]): Promise<{ ok: boolean; wrong?: number[] }> {
  const { agent } = await agentOrBounce("/xpress/app/training");
  if (!(await courses()).some((c) => c.id === courseId)) return { ok: false };
  const r = await submitQuiz(agent.agentId, courseId, Array.isArray(answers) ? answers.map(Number) : []);
  revalidateStore("/xpress/app/training");
  revalidateStore("/xpress/app/sell");
  return r.ok ? { ok: true } : { ok: false, wrong: r.wrong };
}

/** Test sites only: the weekly payout run, as the ERP would do it. */
export async function mockPayoutAction(): Promise<void> {
  const { session, agent } = await agentOrBounce("/xpress/app/earnings");
  await mockRunPayout(agent, session.customer.phone);
  revalidateStore("/xpress/app/earnings");
}
