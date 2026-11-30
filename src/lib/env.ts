/**
 * Boot-time environment check. Production fails fast with one readable list
 * instead of a request-time "fetch failed" or a broken metadata URL.
 */

const PLACEHOLDER = /(your_|example\.com|project-ref|changeme)/i;

function present(value: string | undefined): value is string {
  return Boolean(value && value.trim() && !PLACEHOLDER.test(value));
}

function urlProblem(name: string, value: string | undefined, httpsOnly: boolean): string | null {
  if (!present(value)) return `${name} is missing.`;
  try {
    const url = new URL(value);
    const loopback = url.hostname === "127.0.0.1" || url.hostname === "localhost";
    if (httpsOnly && url.protocol !== "https:" && !loopback) {
      return `${name} must use https in production (http is allowed on loopback).`;
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return `${name} must be an http(s) URL.`;
    }
    return null;
  } catch {
    return `${name} is not a valid URL.`;
  }
}

export function envProblems(env: NodeJS.ProcessEnv = process.env): string[] {
  const problems: string[] = [];

  if (!present(env.GEMINI_API_KEY)) {
    problems.push("GEMINI_API_KEY is missing (server-only Gemini key).");
  }

  const supabase = urlProblem(
    "NEXT_PUBLIC_SUPABASE_URL",
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NODE_ENV === "production",
  );
  if (supabase) problems.push(supabase);

  if (!present(env.NEXT_PUBLIC_SUPABASE_ANON_KEY)) {
    problems.push("NEXT_PUBLIC_SUPABASE_ANON_KEY is missing.");
  }

  const site = urlProblem(
    "NEXT_PUBLIC_SITE_URL",
    env.NEXT_PUBLIC_SITE_URL,
    env.NODE_ENV === "production",
  );
  if (site) problems.push(site);

  return problems;
}

/**
 * Called from instrumentation.register() on the Node runtime. A local dev
 * server only warns so a UI-only session still starts; a production server
 * refuses to boot. Build-time imports are skipped because `next build` runs
 * without runtime secrets in CI.
 */
export function assertEnv(): void {
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  const problems = envProblems();
  if (!problems.length) return;

  const message = [
    "coci cannot start with this environment:",
    ...problems.map((problem) => `  - ${problem}`),
    "Copy .env.example to .env.local and fill every value, then restart.",
  ].join("\n");

  if (process.env.NODE_ENV === "production") {
    throw new Error(message);
  }
  console.warn(`[coci] ${message}`);
}
