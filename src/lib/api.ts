"use client";

import { db } from "./db";

/**
 * Bearer header for the AI routes. Empty when signed out, which the routes
 * answer with a 401 and a sentence the UI can show as-is.
 */
export async function authHeaders(): Promise<Record<string, string>> {
  const sb = db();
  if (!sb) return {};
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}
