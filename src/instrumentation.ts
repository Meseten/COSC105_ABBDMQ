/**
 * Next.js server hooks. register() checks the environment once per server
 * instance; onRequestError puts route failures into the host's log stream
 * (Vercel Functions/Logs) without printing cookies or headers.
 */

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { assertEnv } = await import("./lib/env");
    assertEnv();
  }
}

export async function onRequestError(
  error: unknown,
  request: { path: string; method: string },
  context: { routePath: string; routeType: string },
) {
  const err = error instanceof Error ? error : new Error(String(error));
  const digest = (error as { digest?: string } | null)?.digest;
  console.error(
    JSON.stringify({
      scope: "request",
      path: request.path,
      method: request.method,
      route: context.routePath,
      type: context.routeType,
      name: err.name,
      message: err.message,
      digest: digest ?? null,
    }),
  );
}
