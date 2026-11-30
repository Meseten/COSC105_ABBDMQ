import { expect, test } from "@playwright/test";

/*
 * S6 and S8 in SECURITY.md. Feedback needs a signed-in cook (the insert policy
 * is authenticated-only), and the service worker is only allowed to shelf the
 * five public routes, so no signed-in screen can survive sign-out on a shared
 * phone.
 */

test("feedback asks a guest to sign in instead of showing the form", async ({ page }) => {
  await page.goto("/help");
  await expect(
    page.getByRole("link", { name: "Sign in to send feedback" }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByLabel("Message")).toHaveCount(0);
});

test("the service worker only caches public pages", async ({ request }) => {
  const res = await request.get("/sw.js");
  expect(res.ok()).toBe(true);
  const source = await res.text();

  expect(source).toMatch(/const CACHE = "coci-[a-z0-9]+"/);
  expect(source).not.toContain("__BUILD_VERSION__");
  expect(source).toContain("PUBLIC_PAGES");
  expect(source).toContain('"/login"');
  expect(source).toContain("no-store");
  expect(source).toContain("private");
  expect(source).toContain("coci:clear-cache");

  // None of the signed-in screens may sit in PUBLIC_PAGES. Other references
  // (the push click target, for example) are allowed.
  const allowlist = source
    .split("\n")
    .find((line) => line.trimStart().startsWith("const PUBLIC_PAGES"));
  expect(allowlist).toBeTruthy();
  for (const route of [
    "profile",
    "settings",
    "saved",
    "recipes",
    "pantry",
    "friends",
    "notifications",
    "groceries",
  ]) {
    expect(allowlist).not.toContain(`"/${route}"`);
  }
});
