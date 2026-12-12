import "server-only";

import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransportFuture,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";

import { db } from "../db";
import { site } from "../site";

/**
 * Passkeys (WebAuthn): sign in with the fingerprint, face or screen lock of a
 * phone or computer. Nothing to type or remember, nothing a fake site can
 * reuse, and it keeps working when the SIM changes, because the key lives on
 * the handset (and syncs through Google or Apple).
 */

const CHALLENGE_TTL_MS = 5 * 60_000;
export const MAX_PASSKEYS = 10;

/** The site's host name is the passkey's "relying party". SITE_URL must be the address people use. */
function rp() {
  const url = new URL(site.url);
  return { id: process.env.PASSKEY_RP_ID ?? url.hostname, origin: url.origin, name: site.shortName };
}

async function saveChallenge(challenge: string, purpose: "register" | "sign_in" | "reauth", customerId: string | null) {
  // Old challenges are tidied as new ones are made; they're single-use anyway.
  await db.webAuthnChallenge.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await db.webAuthnChallenge.create({ data: { challenge, purpose, customerId, expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS) } });
}

/** Takes the challenge the browser signed: it must be ours, unexpired, for this purpose, and is used once. */
async function takeChallenge(clientDataJSON: string, purpose: string, customerId: string | null): Promise<string | null> {
  let challenge: string;
  try {
    challenge = JSON.parse(Buffer.from(clientDataJSON, "base64url").toString("utf8")).challenge;
  } catch {
    return null;
  }
  if (typeof challenge !== "string") return null;
  const row = await db.webAuthnChallenge.findUnique({ where: { challenge } });
  if (!row) return null;
  await db.webAuthnChallenge.delete({ where: { id: row.id } }).catch(() => null);
  if (row.purpose !== purpose || row.expiresAt.getTime() < Date.now() || row.customerId !== customerId) return null;
  return challenge;
}

/** "Android phone", "iPhone", "Windows computer": how the passkey is listed. */
export function passkeyLabel(userAgent: string | null): string {
  const ua = userAgent ?? "";
  if (/iPhone/i.test(ua)) return "iPhone";
  if (/iPad/i.test(ua)) return "iPad";
  if (/Android/i.test(ua)) return "Android phone";
  if (/Windows/i.test(ua)) return "Windows computer";
  if (/Mac OS X/i.test(ua)) return "Mac";
  if (/CrOS/i.test(ua)) return "Chromebook";
  return "This device";
}

export async function registrationOptions(customer: { id: string; phone: string | null; firstName: string | null; lastName: string | null }): Promise<PublicKeyCredentialCreationOptionsJSON> {
  const existing = await db.passkey.findMany({ where: { customerId: customer.id }, select: { credentialId: true, transports: true } });
  const { id, name } = rp();
  const options = await generateRegistrationOptions({
    rpName: name,
    rpID: id,
    // The account id, never the phone: the passkey stays valid when the number changes.
    userID: new TextEncoder().encode(customer.id),
    userName: [customer.firstName, customer.lastName].filter(Boolean).join(" ") || "Deed account",
    userDisplayName: [customer.firstName, customer.lastName].filter(Boolean).join(" ") || "Deed account",
    attestationType: "none",
    excludeCredentials: existing.map((p) => ({ id: p.credentialId, transports: p.transports as AuthenticatorTransportFuture[] })),
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
  });
  await saveChallenge(options.challenge, "register", customer.id);
  return options;
}

export type PasskeyResult = { ok: true } | { ok: false; error: string };

export async function finishRegistration(customerId: string, response: RegistrationResponseJSON, userAgent: string | null): Promise<PasskeyResult> {
  if ((await db.passkey.count({ where: { customerId } })) >= MAX_PASSKEYS) return { ok: false, error: `You can keep up to ${MAX_PASSKEYS} passkeys. Remove one you no longer use first.` };
  const challenge = await takeChallenge(response.response?.clientDataJSON ?? "", "register", customerId);
  if (!challenge) return { ok: false, error: "That took too long. Try again." };
  const { id, origin } = rp();
  const v = await verifyRegistrationResponse({ response, expectedChallenge: challenge, expectedOrigin: origin, expectedRPID: id, requireUserVerification: true }).catch(() => null);
  if (!v?.verified || !v.registrationInfo) return { ok: false, error: "Your device didn't make the passkey. Try again." };
  const { credential, credentialBackedUp } = v.registrationInfo;
  if (await db.passkey.findUnique({ where: { credentialId: credential.id } })) return { ok: false, error: "This passkey is already saved." };
  await db.passkey.create({
    data: {
      customerId,
      credentialId: credential.id,
      publicKey: Buffer.from(credential.publicKey),
      counter: credential.counter,
      transports: credential.transports ?? [],
      label: passkeyLabel(userAgent),
      backedUp: credentialBackedUp,
    },
  });
  return { ok: true };
}

/** Sign-in options: no account named, so the phone or computer offers the passkeys it holds for Deed. */
export async function signInOptions(): Promise<PublicKeyCredentialRequestOptionsJSON> {
  const options = await generateAuthenticationOptions({ rpID: rp().id, userVerification: "required" });
  await saveChallenge(options.challenge, "sign_in", null);
  return options;
}

/** Proving it's you while signed in: only this account's passkeys. */
export async function reauthOptions(customerId: string): Promise<PublicKeyCredentialRequestOptionsJSON | null> {
  const keys = await db.passkey.findMany({ where: { customerId }, select: { credentialId: true, transports: true } });
  if (!keys.length) return null;
  const options = await generateAuthenticationOptions({ rpID: rp().id, userVerification: "required", allowCredentials: keys.map((k) => ({ id: k.credentialId, transports: k.transports as AuthenticatorTransportFuture[] })) });
  await saveChallenge(options.challenge, "reauth", customerId);
  return options;
}

/** Checks a passkey answer. Returns the account it belongs to. */
export async function verifyPasskey(response: AuthenticationResponseJSON, purpose: "sign_in" | "reauth", customerId: string | null = null): Promise<{ ok: true; customerId: string } | { ok: false; error: string }> {
  const key = await db.passkey.findUnique({ where: { credentialId: String(response?.id ?? "") } });
  // Still use up the challenge, so a stale one can't be tried again.
  const challenge = await takeChallenge(response?.response?.clientDataJSON ?? "", purpose, customerId);
  if (!key) return { ok: false, error: "This passkey isn't saved on any Deed account. Sign in with your phone number, then add it again." };
  if (!challenge) return { ok: false, error: "That took too long. Try again." };
  if (customerId && key.customerId !== customerId) return { ok: false, error: "That passkey belongs to a different account." };
  const { id, origin } = rp();
  const v = await verifyAuthenticationResponse({
    response,
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRPID: id,
    requireUserVerification: true,
    credential: { id: key.credentialId, publicKey: new Uint8Array(key.publicKey), counter: key.counter, transports: key.transports as AuthenticatorTransportFuture[] },
  }).catch(() => null);
  if (!v?.verified) return { ok: false, error: "Your passkey couldn't be checked. Try again, or use a code." };
  await db.passkey.update({ where: { id: key.id }, data: { counter: v.authenticationInfo.newCounter, lastUsedAt: new Date() } });
  return { ok: true, customerId: key.customerId };
}
