import { expect, test } from "@playwright/test";

/*
 * S7 in SECURITY.md. The policy is enforced per document, scripts carry a
 * per-request nonce instead of 'unsafe-inline', and the photo and realtime
 * origins are the project's own.
 */

test("every document ships an enforced, nonced policy", async ({ request }) => {
  const res = await request.get("/");
  const headers = res.headers();
  const csp = headers["content-security-policy"] ?? "";

  expect(csp).not.toBe("");
  expect(headers["content-security-policy-report-only"]).toBeUndefined();

  const directives = new Map(
    csp
      .split(";")
      .map((part) => part.trim().split(/\s+/))
      .filter(([name]) => Boolean(name))
      .map(([name, ...rest]) => [name, rest.join(" ")]),
  );

  const scriptSrc = directives.get("script-src") ?? "";
  expect(scriptSrc).toContain("'nonce-");
  expect(scriptSrc).not.toContain("'unsafe-inline'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("frame-ancestors 'none'");

  // The project's Supabase host, not a wildcard placeholder.
  expect(directives.get("img-src") ?? "").toMatch(/https:\/\/[a-z0-9]+\.supabase\.co/);
  expect(directives.get("connect-src") ?? "").toMatch(/wss:\/\/[a-z0-9]+\.supabase\.co/);

  const html = await res.text();
  expect(html).toMatch(/<script[^>]+nonce="/);
});
