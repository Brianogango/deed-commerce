"use server";

import { localize } from "@/lib/i18n/messages";

import { revalidateTag } from "next/cache";

import { revalidateStore } from "@/lib/revalidate";
import { redirect } from "next/navigation";

import { accountScope } from "@/lib/account";
import { db } from "@/lib/db";
import { CACHE_TAGS, isMockMode } from "@/lib/erp/client";
import { moderateReview, type ReviewErrors, submitReview } from "@/lib/reviews";

export interface ReviewFormState {
  errors: ReviewErrors;
  values?: { rating: number; title: string; body: string };
}

async function submitReviewActionInner(_prev: ReviewFormState, form: FormData): Promise<ReviewFormState> {
  const { session, orderWhere } = await accountScope("/account/reviews");
  const values = { rating: Number(form.get("rating") ?? 0), title: String(form.get("title") ?? "").slice(0, 200), body: String(form.get("body") ?? "").slice(0, 3000) };
  const r = await submitReview(session.customerId, orderWhere, String(form.get("item") ?? ""), values);
  if (!r.ok) return { errors: r.errors, values };
  revalidateStore("/account/reviews");
  redirect("/account/reviews?sent=1");
}

/** Test sites only: play the ERP moderator for your own review. */
export async function mockModerateAction(reviewId: string, decision: "publish" | "reject"): Promise<void> {
  if (!isMockMode() || process.env.SITE_ENV === "production") return;
  const { session } = await accountScope("/account/reviews");
  const own = await db.review.findFirst({ where: { id: reviewId, customerId: session.customerId } });
  if (!own) return;
  const r = await moderateReview(reviewId, decision, decision === "reject" ? "Test moderator rejected it" : undefined);
  if (r) revalidateTag(CACHE_TAGS.product(r.erpProductId), { expire: 0 });
  revalidateStore("/account/reviews");
}

export async function submitReviewAction(...args: Parameters<typeof submitReviewActionInner>) {
  return localize(await submitReviewActionInner(...args));
}
