import { NextResponse } from "next/server";

/**
 * Last-resort sink for the global error boundary. There is no Sentry DSN in
 * this project yet, so the report becomes a structured Vercel log line. The
 * endpoint is intentionally tiny and bounded: a crash loop must not turn into
 * an unbounded log or a write path into the database.
 */

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let windowStart = 0;
let windowCount = 0;

function withinBudget(): boolean {
  const now = Date.now();
  if (now - windowStart > 60_000) {
    windowStart = now;
    windowCount = 0;
  }
  windowCount += 1;
  return windowCount <= 120;
}

function clean(value: unknown, limit: number): string | null {
  return typeof value === "string" && value ? value.slice(0, limit) : null;
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) {
        return new NextResponse(null, { status: 403 });
      }
    } catch {
      return new NextResponse(null, { status: 403 });
    }
  }

  if (!withinBudget()) {
    return new NextResponse(null, { status: 429 });
  }

  const raw = await request.text();
  if (raw.length > 4096) {
    return new NextResponse(null, { status: 413 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  console.error(
    JSON.stringify({
      scope: "client",
      message: clean(body.message, 300),
      digest: clean(body.digest, 100),
      url: clean(body.url, 300),
      stack: clean(body.stack, 2000),
    }),
  );
  return new NextResponse(null, { status: 204 });
}
