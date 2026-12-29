import "server-only";

import type { Prisma, Review } from "@prisma/client";
import { refreshStorePage } from "./refresh";

import { db } from "./db";
import type { Product, Rating } from "./erp/types";
import { wants } from "./messages";
import { absoluteUrl } from "./site";
import { sendEmailQuietly } from "./email";
import { sendSms } from "./sms";

/**
 * Verified-buyer reviews (§12, Phase 3). The store owns them: only a customer
 * whose order line was handed over can review it, once; every review waits for
 * moderation in the ERP before it shows; ratings are computed only from
 * published reviews, never supplied or invented (§17).
 */

export const HANDED_OVER = ["COLLECTED", "DELIVERED"] as const;
export const TITLE_MAX = 80;
export const BODY_MIN = 20;
export const BODY_MAX = 1500;

function slug(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Renewed listings are one serial each, so their reviews are pooled per model; everything else per product. */
export function reviewKeyFor(p: { id: string; name: string; unit?: unknown } | { erpProductId: string; name: string; sellingMode: string }): string {
  // An order line also has an `id`, so tell them apart by the line's own fields.
  if ("erpProductId" in p && "sellingMode" in p) {
    return p.sellingMode === "DEED_RENEWED" ? `model:${slug(p.name.split(" · ")[0]!)}` : `product:${p.erpProductId}`;
  }
  return p.unit ? `model:${slug(p.name.split(" — ")[0]!)}` : `product:${p.id}`;
}

export interface ReviewInput {
  rating: number;
  title: string;
  body: string;
}

export type ReviewErrors = Partial<Record<"rating" | "title" | "body" | "form", string>>;

const URL_LIKE = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|co\.ke|ke|net|org|io)\b)/i;
const PHONE_LIKE = /(\+?\d[\d\s-]{8,}\d)/;

export function validateReview(input: ReviewInput): ReviewErrors {
  const e: ReviewErrors = {};
  if (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5) e.rating = "Choose 1 to 5 stars.";
  const title = input.title.trim();
  const body = input.body.trim();
  if (title.length < 3) e.title = "Add a short title.";
  else if (title.length > TITLE_MAX) e.title = `Keep the title under ${TITLE_MAX} characters.`;
  if (body.length < BODY_MIN) e.body = `Tell other buyers a little more (at least ${BODY_MIN} characters).`;
  else if (body.length > BODY_MAX) e.body = `Keep it under ${BODY_MAX} characters.`;
  // Personal details and links never reach a public page.
  if (!e.body && (URL_LIKE.test(body) || PHONE_LIKE.test(body))) e.body = "Leave out links and phone numbers.";
  if (!e.title && (URL_LIKE.test(title) || PHONE_LIKE.test(title))) e.title = "Leave out links and phone numbers.";
  return e;
}

/** Lines the customer can review: handed over, not fully returned, not yet reviewed. */
export async function reviewableItems(orderWhere: Prisma.OrderWhereInput) {
  const items = await db.orderItem.findMany({
    where: {
      order: { ...orderWhere, events: { some: { state: { in: [...HANDED_OVER] } } } },
      review: null,
    },
    include: { order: { select: { number: true } } },
    orderBy: { order: { createdAt: "desc" } },
    take: 50,
  });
  return items.filter((i) => i.refundedQuantity < i.quantity);
}

export async function submitReview(customerId: string, orderWhere: Prisma.OrderWhereInput, orderItemId: string, input: ReviewInput): Promise<{ ok: true } | { ok: false; errors: ReviewErrors }> {
  const errors = validateReview(input);
  if (Object.keys(errors).length) return { ok: false, errors };
  const item = await db.orderItem.findFirst({
    where: { id: orderItemId, order: { ...orderWhere, customerId } },
    include: { order: { include: { events: { where: { state: { in: [...HANDED_OVER] } }, take: 1 } } } },
  });
  if (!item) return { ok: false, errors: { form: "We can't find that purchase on your account." } };
  if (!item.order.events.length) return { ok: false, errors: { form: "You can review this once you have it." } };
  if (item.refundedQuantity >= item.quantity) return { ok: false, errors: { form: "This item was returned, so it can't be reviewed." } };
  const customer = await db.customer.findUniqueOrThrow({ where: { id: customerId } });
  const displayName = customer.firstName ? `${customer.firstName.trim()}${customer.lastName ? ` ${customer.lastName.trim()[0]!.toUpperCase()}.` : ""}` : "Deed customer";
  try {
    await db.review.create({
      data: {
        customerId,
        orderId: item.orderId,
        orderItemId: item.id,
        erpProductId: item.erpProductId,
        reviewKey: reviewKeyFor(item),
        productName: item.name,
        displayName,
        rating: input.rating,
        title: input.title.trim(),
        body: input.body.trim(),
      },
    });
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") return { ok: false, errors: { form: "You've already reviewed this." } };
    throw err;
  }
  return { ok: true };
}

// ---------------------------------------------------------------- moderation (ERP)

/** Applied from the ERP's review.moderated event, or the test-site moderator. Returns the review's key for cache refresh. */
export async function moderateReview(reviewId: string, decision: "publish" | "reject", reason?: string): Promise<Review | null> {
  const r = await db.review.findUnique({ where: { id: reviewId } });
  if (!r) return null;
  const updated = await db.review.update({
    where: { id: reviewId },
    data: { status: decision === "publish" ? "PUBLISHED" : "REJECTED", rejectReason: decision === "reject" ? (reason ?? "").slice(0, 300) || null : null, moderatedAt: new Date() },
  });
  ratingCache = undefined;
  // Product pages are pre-rendered; refresh them so the review and rating show. Renewed reviews are
  // pooled per model, so every renewed unit page is refreshed (moderation is rare, pages rebuild on next view).
  const item = await db.orderItem.findUnique({ where: { id: r.orderItemId }, select: { productPath: true } });
  try {
    // In every copy of the shop (lib/refresh.ts): these pages are cached by each of them.
    if (r.reviewKey.startsWith("model:")) refreshStorePage("/renewed/[slug]", "page");
    else if (item?.productPath) refreshStorePage(item.productPath);
  } catch {
    /* not in a request (tests, scripts) */
  }
  return updated;
}

/** What the ERP's moderation queue reads: pending reviews with the product, never the customer's phone. */
export async function pendingForModeration(limit = 100) {
  const rows = await db.review.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "asc" }, take: limit, include: { order: { select: { number: true } } } });
  return rows.map((r) => ({ id: r.id, orderNumber: r.order.number, productId: r.erpProductId, productName: r.productName, displayName: r.displayName, rating: r.rating, title: r.title, body: r.body, createdAt: r.createdAt.toISOString() }));
}

// ---------------------------------------------------------------- ratings

let ratingCache: { at: number; map: Map<string, Rating> } | undefined;
const RATING_TTL = 60_000;

async function ratings(): Promise<Map<string, Rating>> {
  if (ratingCache && Date.now() - ratingCache.at < RATING_TTL) return ratingCache.map;
  const rows = await db.review.groupBy({ by: ["reviewKey"], where: { status: "PUBLISHED" }, _avg: { rating: true }, _count: { _all: true } });
  const map = new Map(rows.map((r) => [r.reviewKey, { average: Math.round((r._avg.rating ?? 0) * 10) / 10, count: r._count._all }]));
  ratingCache = { at: Date.now(), map };
  return map;
}

/**
 * Replaces any rating on the products with the store's published reviews.
 * If the database can't be reached, products show no rating rather than a guess.
 */
const NO_RATINGS = new Map<string, Rating>();

/**
 * The published ratings by review key. The same Map object comes back until the ratings are read again
 * (once a minute, or when a review is published), so a caller can tell "nothing changed" by identity.
 */
export async function storeRatings(): Promise<Map<string, Rating>> {
  try {
    return await ratings();
  } catch {
    return NO_RATINGS;
  }
}

export async function withStoreRatings<T extends Product>(products: T[], known?: Map<string, Rating>): Promise<T[]> {
  const map = known ?? (await storeRatings());
  return products.map((p) => {
    const r = map.get(reviewKeyFor(p));
    return { ...p, rating: r && r.count > 0 ? r : undefined };
  });
}

export async function publishedReviews(product: Product, take = 6) {
  const key = reviewKeyFor(product);
  const [rows, dist] = await Promise.all([
    db.review.findMany({ where: { reviewKey: key, status: "PUBLISHED" }, orderBy: { createdAt: "desc" }, take }),
    db.review.groupBy({ by: ["rating"], where: { reviewKey: key, status: "PUBLISHED" }, _count: { _all: true } }),
  ]).catch(() => [[], []] as const);
  const count = dist.reduce((n, d) => n + d._count._all, 0);
  const average = count ? Math.round((dist.reduce((n, d) => n + d.rating * d._count._all, 0) / count) * 10) / 10 : 0;
  const byStars = [5, 4, 3, 2, 1].map((s) => ({ stars: s, count: dist.find((d) => d.rating === s)?._count._all ?? 0 }));
  return { key, pooled: key.startsWith("model:"), count, average, byStars, reviews: rows };
}

/** The newest published verified reviews of 4 or 5 stars, for the home page. Empty if the database can't be reached. */
export async function latestPublishedReviews(take = 3) {
  return db.review
    .findMany({ where: { status: "PUBLISHED", rating: { gte: 4 } }, orderBy: { createdAt: "desc" }, take, select: { id: true, displayName: true, rating: true, title: true, body: true, productName: true } })
    .catch(() => []);
}

/** The store's average rating and how many verified reviews it rests on (published reviews only). */
export async function storeReviewSummary(): Promise<{ average: number; count: number }> {
  const a = await db.review.aggregate({ where: { status: "PUBLISHED" }, _avg: { rating: true }, _count: { _all: true } }).catch(() => null);
  return { average: Math.round((a?._avg.rating ?? 0) * 10) / 10, count: a?._count._all ?? 0 };
}

// ---------------------------------------------------------------- review requests (Phase 4)

export const REVIEW_REQUEST_AFTER_DAYS = 3;

/**
 * One request per order, a few days after hand-over, asking for a review of what
 * hasn't been reviewed: by SMS, or by email when the buyer has no phone on the
 * account or chose email instead. Respects the customer's "Review requests" preference.
 * Run daily by the scheduled job. Returns how many were sent.
 */
export async function sendReviewRequests(now = new Date(), limit = 200): Promise<number> {
  const from = new Date(now.getTime() - 30 * 86_400_000);
  const to = new Date(now.getTime() - REVIEW_REQUEST_AFTER_DAYS * 86_400_000);
  const orders = await db.order.findMany({
    where: { reviewRequestedAt: null, events: { some: { state: { in: [...HANDED_OVER] }, occurredAt: { gte: from, lte: to } } } },
    include: { items: { include: { review: { select: { id: true } } } }, customer: { select: { id: true, phone: true, email: true, emailVerifiedAt: true } } },
    take: limit,
  });
  let sent = 0;
  for (const o of orders) {
    const open = o.items.filter((i) => !i.review && i.refundedQuantity < i.quantity);
    if (open.length) {
      const name = open[0]!.name.split(" · ")[0];
      if (o.customer.phone && (await wants(o.customer.id, "reviews", "sms"))) {
        await sendSms(o.customer.phone, `Deed: How's your ${name}? A short review helps other buyers: ${absoluteUrl("/account/reviews")} Stop these: ${absoluteUrl("/account/messages")}`);
        sent += 1;
      } else if (o.customer.email && o.customer.emailVerifiedAt && (await wants(o.customer.id, "reviews", "email"))) {
        await sendEmailQuietly({
          to: o.customer.email,
          subject: `How's your ${name}?`,
          text: `Thanks for buying from Deed. A short review of your ${name} helps other buyers choose, and takes a minute: ${absoluteUrl("/account/reviews")}\n\nYou can stop review requests in your message settings: ${absoluteUrl("/account/messages")}`,
        });
        sent += 1;
      }
    }
    await db.order.update({ where: { id: o.id }, data: { reviewRequestedAt: now } });
  }
  return sent;
}
