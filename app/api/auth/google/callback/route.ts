import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { accountForVerifiedEmail, finishStrongSignIn } from "@/lib/auth/accounts";
import { GOOGLE_COOKIE, googleConfigured, googleProfile, readGoogleCookie, stateMatches } from "@/lib/auth/google";
import { safeNext } from "@/lib/auth/request";
import { publicUrl } from "@/lib/public-url";

/** Google sends the customer back here with a one-time code. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const saved = readGoogleCookie(jar.get(GOOGLE_COOKIE)?.value);
  jar.delete({ name: GOOGLE_COOKIE, path: "/api/auth/google" });
  const next = safeNext(saved?.next);
  const failed = (why: string) => {
    if (why !== "access_denied") console.warn(`[google] sign-in failed: ${why}`);
    return NextResponse.redirect(publicUrl(`/sign-in?next=${encodeURIComponent(next)}&google=failed`, req), 303);
  };
  if (!googleConfigured() || !saved) return failed("no_state");
  if (url.searchParams.get("error")) return failed(url.searchParams.get("error")!.slice(0, 40));
  const code = url.searchParams.get("code");
  if (!code || !stateMatches(url.searchParams.get("state"), saved.state)) return failed("state");
  const profile = await googleProfile(code, saved.verifier, saved.nonce).catch((e: Error) => ({ error: e.message.slice(0, 80) }));
  if ("error" in profile) return failed(profile.error);
  const account = await accountForVerifiedEmail(profile.email, { googleSub: profile.sub, firstName: profile.givenName, lastName: profile.familyName });
  return NextResponse.redirect(publicUrl(await finishStrongSignIn(account.id, "google", next), req), 303);
}
