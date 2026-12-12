import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

import { isMockMode } from "../erp/client";
import { absoluteUrl } from "../site";
import { newToken } from "./tokens";

/**
 * "Continue with Google" (OpenID Connect, authorization code with PKCE). Set GOOGLE_CLIENT_ID and
 * GOOGLE_CLIENT_SECRET from a Google Cloud OAuth client (type "Web application") whose authorised
 * redirect URI is {SITE_URL}/api/auth/google/callback.
 */
export const GOOGLE_COOKIE = "deed_google";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const ISSUERS = new Set(["accounts.google.com", "https://accounts.google.com"]);

export function googleConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

/** Test sites without Google keys: a stand-in page plays Google's account picker. Never on the live site. */
export function googleStandIn(): boolean {
  return !googleConfigured() && isMockMode() && process.env.SITE_ENV !== "production";
}

export function googleAvailable(): boolean {
  return googleConfigured() || googleStandIn();
}

export const googleRedirectUri = () => absoluteUrl("/api/auth/google/callback");

const b64url = (b: Buffer) => b.toString("base64url");

/** The redirect to Google, and what the callback must check (kept in a short-lived httpOnly cookie). */
export function googleStart(next: string): { url: string; cookie: string } {
  const state = newToken();
  const nonce = newToken();
  const verifier = newToken();
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: googleRedirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return { url: `${AUTH_URL}?${q}`, cookie: JSON.stringify({ state, nonce, verifier, next }) };
}

export interface GoogleProfile {
  sub: string;
  email: string;
  givenName?: string;
  familyName?: string;
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Reads the callback cookie; null if it's missing or malformed. */
export function readGoogleCookie(raw: string | undefined): { state: string; nonce: string; verifier: string; next: string } | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    if (typeof v.state !== "string" || typeof v.nonce !== "string" || typeof v.verifier !== "string" || typeof v.next !== "string") return null;
    return { state: v.state, nonce: v.nonce, verifier: v.verifier, next: v.next };
  } catch {
    return null;
  }
}

/**
 * Checks the ID token's claims. It comes straight from Google's token endpoint over TLS, so
 * (OpenID Connect Core 3.1.3.7) its issuer, audience, expiry and nonce are what need checking.
 */
export function profileFromIdToken(idToken: string, expected: { clientId: string; nonce: string }, now = Date.now()): GoogleProfile | { error: string } {
  const part = idToken.split(".")[1];
  if (!part) return { error: "bad_token" };
  let c: Record<string, unknown>;
  try {
    c = JSON.parse(Buffer.from(part, "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    return { error: "bad_token" };
  }
  if (typeof c.iss !== "string" || !ISSUERS.has(c.iss)) return { error: "issuer" };
  const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (!aud.includes(expected.clientId)) return { error: "audience" };
  if (typeof c.exp !== "number" || c.exp * 1000 < now) return { error: "expired" };
  if (typeof c.nonce !== "string" || !same(c.nonce, expected.nonce)) return { error: "nonce" };
  if (typeof c.sub !== "string" || !c.sub) return { error: "subject" };
  if (typeof c.email !== "string" || (c.email_verified !== true && c.email_verified !== "true")) return { error: "unverified_email" };
  return {
    sub: c.sub,
    email: c.email.trim().toLowerCase(),
    givenName: typeof c.given_name === "string" ? c.given_name.slice(0, 60) : undefined,
    familyName: typeof c.family_name === "string" ? c.family_name.slice(0, 60) : undefined,
  };
}

/** Swaps the code for tokens and returns the verified profile. */
export async function googleProfile(code: string, verifier: string, nonce: string): Promise<GoogleProfile | { error: string }> {
  const clientId = process.env.GOOGLE_CLIENT_ID ?? "";
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: googleRedirectUri(),
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return { error: `token_${res.status}` };
  const body = (await res.json().catch(() => null)) as { id_token?: unknown } | null;
  if (typeof body?.id_token !== "string") return { error: "no_id_token" };
  return profileFromIdToken(body.id_token, { clientId, nonce });
}

export function stateMatches(a: string | null, b: string): boolean {
  return Boolean(a) && same(a!, b);
}
