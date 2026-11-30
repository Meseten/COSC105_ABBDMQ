import { NextResponse } from "next/server";

/**
 * Uptime probe for Vercel and external monitors. The tiny profiles read wakes
 * the free-tier Supabase project, so a scheduled ping also keeps it warm.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    return NextResponse.json(
      { ok: false, supabase: "unconfigured", checkedAt: new Date().toISOString() },
      { status: 503, headers: NO_STORE },
    );
  }

  try {
    const res = await fetch(`${url}/rest/v1/profiles?select=id&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) throw new Error(`supabase ${res.status}`);
    return NextResponse.json(
      { ok: true, supabase: "reachable", checkedAt: new Date().toISOString() },
      { headers: NO_STORE },
    );
  } catch {
    return NextResponse.json(
      { ok: false, supabase: "unreachable", checkedAt: new Date().toISOString() },
      { status: 503, headers: NO_STORE },
    );
  }
}
