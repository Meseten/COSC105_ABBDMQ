import { expect, test } from "@playwright/test";

/*
 * S6 and S8 in SECURITY.md. Feedback needs a signed-in cook (the insert policy
 * is authenticated-only). The service worker shelves client-rendered kitchen
 * shells, never API responses, and sign-out clears the cache.
 */

test("feedback asks a guest to sign in instead of showing the form", async ({ page }) => {
  await page.goto("/help");
  await expect(
    page.getByRole("link", { name: "Sign in to send feedback" }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByLabel("Message")).toHaveCount(0);
});

test("the service worker shelves kitchen shells but not account pages", async ({ request }) => {
  const res = await request.get("/sw.js");
  expect(res.ok()).toBe(true);
  const source = await res.text();

  expect(source).toMatch(/const CACHE = "coci-[a-z0-9]+"/);
  expect(source).not.toContain("__BUILD_VERSION__");
  expect(source).not.toContain("__BUILD_ASSETS__");
  expect(source).toContain("const BUILD_ASSETS =");
  expect(source).toContain("APP_PAGES");
  expect(source).toContain("SIGNED_IN_SHELLS");
  expect(source).toContain('"/login"');
  expect(source).toContain("no-store");
  expect(source).toContain("private");
  expect(source).toContain("coci:clear-cache");

  // Kitchen shells may sit offline. Account screens stay network-only.
  const allowlist = source.match(/const PAGES = \[([\s\S]*?)\];/)?.[1] ?? "";
  expect(allowlist).not.toBe("");
  for (const route of ["saved", "pantry", "groceries", "recipes", "offline"]) {
    expect(allowlist).toContain(`"/${route}"`);
  }
  for (const route of ["profile", "settings", "friends", "notifications"]) {
    expect(allowlist).not.toContain(`"/${route}"`);
  }
  const signedIn = source.match(/const SIGNED_IN_SHELLS = new Set\(\[([\s\S]*?)\]\);/)?.[1] ?? "";
  for (const route of ["saved", "pantry", "groceries", "recipes"]) {
    expect(signedIn).toContain(`"/${route}"`);
  }
});
