import { NextResponse, type NextRequest } from "next/server";

/**
 * S7: one enforced policy per document. The nonce is generated here and put on
 * the request too, which is how Next.js learns to stamp it on its own scripts.
 * The inline theme bootstrap reads the same header in the root layout.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_ORIGIN = SUPABASE_URL
  ? new URL(SUPABASE_URL).origin
  : "https://*.supabase.co";
const SUPABASE_WS = SUPABASE_ORIGIN.replace(/^http/, "ws");
const DEV = process.env.NODE_ENV !== "production";

export function middleware(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());

  const policy = [
    "default-src 'self'",
    // Next stamps this nonce on its scripts; chunks it inserts later inherit
    // trust through strict-dynamic. Development also needs eval for HMR.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://challenges.cloudflare.com${DEV ? " 'unsafe-eval'" : ""}`,
    // Inline style attributes (progress bars, safe-area padding) need this.
    "style-src 'self' 'unsafe-inline'",
    "frame-src https://challenges.cloudflare.com",
    // Supabase photos plus Google account avatars once OAuth is enabled.
    `img-src 'self' data: blob: ${SUPABASE_ORIGIN} https://*.googleusercontent.com https://challenges.cloudflare.com`,
    "font-src 'self' data:",
    // Gemini is called only from /api routes; the browser never gets its origin.
    `connect-src 'self' ${SUPABASE_ORIGIN} ${SUPABASE_WS} https://vitals.vercel-insights.com https://challenges.cloudflare.com${
      DEV ? " ws://127.0.0.1:* ws://localhost:*" : ""
    }`,
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "report-uri /api/csp-report",
    "report-to csp-endpoint",
    ...(DEV ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("content-security-policy", policy);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Reporting-Endpoints", 'csp-endpoint="/api/csp-report"');
  return response;
}

export const config = {
  matcher: [
    // Documents and API routes. Static output and the worker keep their own
    // headers; the policy belongs on the pages that run scripts.
    "/((?!_next/static|_next/image|favicon\\.ico|icons/|sw\\.js|manifest\\.webmanifest).*)",
  ],
};
