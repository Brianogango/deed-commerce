import { bizIdleStatus } from "@/lib/business/session";

const headers = { "Cache-Control": "private, no-store" };

/** GET: how long the Deed Business session has left. Asking does not extend it. */
export async function GET() {
  return Response.json(await bizIdleStatus(false), { headers });
}

/**
 * POST: the person is using the site (the browser saw a key, a click or a scroll), so the idle
 * deadline moves forward, up to the 12-hour limit. Sent at most once a minute per tab.
 * The cookie is SameSite=Lax, so another site cannot make this request carry it.
 */
export async function POST() {
  return Response.json(await bizIdleStatus(true), { headers });
}
