import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { pushServerReady, sendPushToUser } from "@/lib/push-server";

export const runtime = "nodejs";

/**
 * Supabase Database Webhook target for `notifications` inserts. The shared
 * secret is stored in the webhook header; the service role is used only here,
 * never in the browser. Body copy is derived from the notification kind, not
 * from arbitrary webhook text.
 */

const SECRET = process.env.PUSH_WEBHOOK_SECRET;
const NO_STORE = { "Cache-Control": "no-store" };

const COPY: Record<string, { body: string }> = {
  follow: { body: "A cook followed your kitchen." },
  follow_request: { body: "A cook asked to follow your kitchen." },
  follow_accept: { body: "A cook accepted your follow request." },
  like: { body: "A cook tasted the heart on your board." },
  comment: { body: "A cook left a chika on your board." },
  save: { body: "A cook saved your board to try." },
  board_invite: { body: "A cook seated you at a group board." },
};

function sameSecret(given: string): boolean {
  if (!SECRET) return false;
  const a = createHash("sha256").update(SECRET).digest();
  const b = createHash("sha256").update(given).digest();
  return timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  if (!SECRET) {
    return NextResponse.json(
      { error: "not_configured" },
      { status: 503, headers: NO_STORE },
    );
  }
  if (!sameSecret(request.headers.get("x-push-secret") ?? "")) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401, headers: NO_STORE });
  }
  if (!pushServerReady()) {
    return NextResponse.json(
      { error: "push_unconfigured" },
      { status: 503, headers: NO_STORE },
    );
  }

  const body = (await request.json().catch(() => null)) as
    | { record?: unknown }
    | Record<string, unknown>
    | null;
  const record =
    body && typeof body === "object" && "record" in body
      ? (body as { record?: unknown }).record
      : body;
  if (!record || typeof record !== "object") {
    return NextResponse.json({ error: "bad_request" }, { status: 400, headers: NO_STORE });
  }
  const row = record as Record<string, unknown>;
  const userId = typeof row.user_id === "string" ? row.user_id : "";
  const kind = typeof row.kind === "string" ? row.kind : "";
  const postId = typeof row.post_id === "string" ? row.post_id : "";
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      userId,
    ) ||
    !COPY[kind]
  ) {
    return NextResponse.json({ error: "bad_request" }, { status: 400, headers: NO_STORE });
  }

  try {
    const summary = await sendPushToUser(userId, {
      title: "coci",
      body: COPY[kind].body,
      url: postId ? `/community/${postId}` : "/notifications",
      tag: `coci-${kind}-${postId || userId}`,
    });
    return NextResponse.json({ ok: true, ...summary }, { headers: NO_STORE });
  } catch {
    return NextResponse.json(
      { error: "delivery_failed" },
      { status: 502, headers: NO_STORE },
    );
  }
}
