"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;
let clientTried = false;
let missingWarned = false;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/**
 * Which providers the project has switched on. Supabase publishes this
 * publicly, so the sign-in screen can explain a disabled provider instead of
 * letting the browser land on the raw JSON error page.
 * null = the check itself failed, so the caller should just try the flow.
 */
export async function providerEnabled(name: string): Promise<boolean | null> {
  if (!url || !anonKey) return null;
  try {
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: anonKey } });
    if (!res.ok) return null;
    const body = (await res.json()) as { external?: Record<string, unknown> };
    const flag = body.external?.[name];
    return typeof flag === "boolean" ? flag : null;
  } catch {
    return null;
  }
}

/** Browser Supabase client, or null when the project is not configured. */
export function db(): SupabaseClient | null {
  if (client) return client;
  if (!url || !anonKey) {
    clientTried = true;
    if (!missingWarned) {
      missingWarned = true;
      console.error(
        "[coci] Supabase is not configured: NEXT_PUBLIC_SUPABASE_URL and " +
          "NEXT_PUBLIC_SUPABASE_ANON_KEY are required. Accounts, community and " +
          "cloud sync are disabled until both are set.",
      );
    }
    return null;
  }
  if (clientTried) return null;
  clientTried = true;
  try {
    client = createClient(url, anonKey);
    return client;
  } catch (err) {
    console.error("[coci] Could not create the Supabase client.", err);
    return null;
  }
}
