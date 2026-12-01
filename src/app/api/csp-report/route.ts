/**
 * CSP reports can carry full document URLs, and those can include tokens or
 * search terms. Strip the query and fragment before logging, cap the payload,
 * and never store the raw body.
 */

export const runtime = "nodejs";

const MAX_BYTES = 16_000;
const WINDOW_MS = 60_000;
const WINDOW_CAP = 120;

let windowStart = 0;
let windowCount = 0;

function withinBudget(): boolean {
  const now = Date.now();
  if (now - windowStart > WINDOW_MS) {
    windowStart = now;
    windowCount = 0;
  }
  windowCount += 1;
  return windowCount <= WINDOW_CAP;
}

function safeUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`.slice(0, 300);
  } catch {
    return null;
  }
}

function text(value: unknown, max = 120): string | null {
  return typeof value === "string" && value ? value.slice(0, max) : null;
}

export async function POST(request: Request) {
  if (!withinBudget()) return new Response(null, { status: 204 });
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) return new Response(null, { status: 204 });
  const raw = await request.text();
  if (raw.length > MAX_BYTES) return new Response(null, { status: 204 });

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 204 });
  }

  // Browsers send either {"csp-report": {...}} or an array of reports.
  const incoming = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && "csp-report" in parsed
      ? [(parsed as { "csp-report": unknown })["csp-report"]]
      : [parsed];

  const reports = incoming.slice(0, 10).flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const row = entry as Record<string, unknown>;
    return [
      {
        directive: text(row["violated-directive"] ?? row.effectiveDirective),
        blocked: safeUrl(row["blocked-uri"]),
        document: safeUrl(row["document-uri"]),
        disposition: text(row.disposition, 20),
      },
    ];
  });

  if (reports.length) {
    console.warn("[csp-report]", JSON.stringify(reports));
  }
  return new Response(null, { status: 204 });
}
