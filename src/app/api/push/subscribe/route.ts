import { NextResponse, type NextRequest } from "next/server";
import { verifyRequest } from "@/lib/api-auth";
import { isSafePushEndpoint } from "@/lib/push-endpoint";

export const runtime = "nodejs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

type Subscription = {
  endpoint?: unknown;
  keys?: { p256dh?: unknown; auth?: unknown };
};

function supabase(token: string, path: string, init: RequestInit) {
  return fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: anonKey ?? "",
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
}

export async function POST(request: NextRequest) {
  const user = await verifyRequest(request);
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!url || !anonKey) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }
  const body = (await request.json().catch(() => null)) as Subscription | null;
  const endpoint = typeof body?.endpoint === "string" ? body.endpoint.slice(0, 2_000) : "";
  const p256dh = typeof body?.keys?.p256dh === "string" ? body.keys.p256dh.slice(0, 500) : "";
  const auth = typeof body?.keys?.auth === "string" ? body.keys.auth.slice(0, 200) : "";
  if (!endpoint || !p256dh || !auth) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  if (!isSafePushEndpoint(endpoint)) {
    return NextResponse.json({ error: "invalid_endpoint" }, { status: 400 });
  }

  const res = await supabase(user.token, "push_subscriptions?on_conflict=endpoint", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({
      user_id: user.id,
      endpoint,
      p256dh,
      auth,
    }),
  }).catch(() => null);
  if (!res || !res.ok) {
    return NextResponse.json({ error: "store_failed" }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const user = await verifyRequest(request);
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!url || !anonKey) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }
  const body = (await request.json().catch(() => null)) as Subscription | null;
  const endpoint = typeof body?.endpoint === "string" ? body.endpoint.slice(0, 2_000) : "";
  if (!endpoint) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const res = await supabase(
    user.token,
    `push_subscriptions?endpoint=eq.${encodeURIComponent(endpoint)}&user_id=eq.${encodeURIComponent(user.id)}`,
    { method: "DELETE" },
  ).catch(() => null);
  if (!res || !res.ok) {
    return NextResponse.json({ error: "store_failed" }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
