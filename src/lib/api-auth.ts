/**
 * Server-only guards for the AI routes. A request is allowed only with a real
 * Supabase access token, and each call claims a slot in the database so the
 * limits survive serverless instances, unlike an in-memory map.
 */

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const TIMEOUT_MS = 6_000;

export type ApiUser = { id: string; token: string };

/** Resolves the caller from the bearer token, or null when it is not a real cook. */
export async function verifyRequest(request: Request): Promise<ApiUser | null> {
  const token = (request.headers.get("authorization") ?? "")
    .replace(/^Bearer\s+/i, "")
    .trim();
  if (!url || !anonKey || !token) return null;
  try {
    const res = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const user = (await res.json()) as { id?: unknown; is_anonymous?: unknown };
    if (typeof user.id !== "string" || user.is_anonymous === true) return null;
    return { id: user.id, token };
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
