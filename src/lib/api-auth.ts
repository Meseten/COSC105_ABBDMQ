/**
 * Server-only guards for the AI routes. A request is allowed only with a real
 * Supabase access token, and each call claims a slot in the database so the
 * limits survive serverless instances, unlike an in-memory map.
 *
 * Access tokens are verified locally against Supabase's published JWKS. The
 * old per-request /auth/v1/user call is gone; the only fallback is a short
 * cache for projects whose access tokens do not carry an email-confirmation
 * claim, because those tokens still need proof that the address is verified.
 */

import { createHash } from "node:crypto";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const TIMEOUT_MS = 6_000;
const EMAIL_CACHE_MS = 5 * 60_000;

export type ApiUser = { id: string; token: string };

type EmailVerdict = { ok: boolean; until: number };
const emailCache = new Map<string, EmailVerdict>();

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function keySet() {
  if (!url) return null;
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`${url}/auth/v1/.well-known/jwks.json`));
  }
  return jwks;
}

function tokenKey(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function claimString(payload: JWTPayload, key: string): string | null {
  const value = payload[key];
  return typeof value === "string" && value.length > 0 ? value : null;
}

function metadataFlag(payload: JWTPayload, key: string): boolean | null {
  for (const bucket of ["user_metadata", "app_metadata"]) {
    const value = payload[bucket];
    if (value && typeof value === "object" && key in value) {
      const flag = (value as Record<string, unknown>)[key];
      if (typeof flag === "boolean") return flag;
    }
  }
  return null;
}

/** Confirmation is a claim where the project provides it; otherwise ask Auth
 * once and remember the answer for a few minutes so the hot path stays local. */
async function hasConfirmedEmail(token: string, payload: JWTPayload): Promise<boolean> {
  if (!claimString(payload, "email")) return false;
  if (claimString(payload, "email_confirmed_at")) return true;
  const verified = metadataFlag(payload, "email_verified");
  if (verified === true) return true;
  if (verified === false) return false;

  const cached = emailCache.get(tokenKey(token));
  if (cached && cached.until > Date.now()) return cached.ok;
  if (!url || !anonKey) return false;

  try {
    const res = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return false;
    const user = (await res.json()) as {
      email?: unknown;
      email_confirmed_at?: unknown;
      is_anonymous?: unknown;
    };
    const ok =
      typeof user.email === "string" &&
      Boolean(user.email) &&
      Boolean(user.email_confirmed_at) &&
      user.is_anonymous !== true;
    emailCache.set(tokenKey(token), { ok, until: Date.now() + EMAIL_CACHE_MS });
    return ok;
  } catch {
    return false;
  }
}

/** Resolves the caller from the bearer token, or null when it is not a real cook. */
export async function verifyRequest(request: Request): Promise<ApiUser | null> {
  const token = (request.headers.get("authorization") ?? "")
    .replace(/^Bearer\s+/i, "")
    .trim();
  const keys = keySet();
  if (!url || !token || !keys) return null;

  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer: `${url}/auth/v1`,
      audience: "authenticated",
      clockTolerance: 5,
    });
    const id = claimString(payload, "sub");
    if (!id || payload.is_anonymous === true) return null;
    if (!(await hasConfirmedEmail(token, payload))) return null;
    return { id, token };
  } catch {
    return null;
  }
}

export type QuotaVerdict = "ok" | "cooldown" | "daily" | "denied" | "unavailable";

/**
 * Claims one call for this cook: a short cooldown between asks plus a daily
 * cap, both counted per user in Postgres. "unavailable" means the claim itself
 * failed, which the route treats as a temporary outage.
 */
export async function claimAiCall(
  user: ApiUser,
  kind: string,
  cooldownSeconds: number,
  dailyCap: number,
): Promise<QuotaVerdict> {
  if (!url || !anonKey) return "unavailable";
  try {
    const res = await fetch(`${url}/rest/v1/rpc/claim_ai_call`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${user.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        p_kind: kind,
        p_cooldown_seconds: cooldownSeconds,
        p_daily_cap: dailyCap,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return "unavailable";
    const verdict = (await res.json()) as string;
    return verdict === "ok" || verdict === "cooldown" || verdict === "daily" || verdict === "denied"
      ? verdict
      : "unavailable";
  } catch {
    return "unavailable";
  }
}
