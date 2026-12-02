import { expect, test, type Page } from "@playwright/test";

/** The box that works without a provider: create, sign out, sign back in. */
const STAMP = Date.now().toString(36);
const EMAIL = `e2e-pass-${STAMP}@e2e.coci.test`;
const PASSWORD = "Plums-in-the-basket1!";

function tokenPresent(page: Page): Promise<boolean> {
  return page.evaluate(() =>
    Object.keys(localStorage).some((k) => k.endsWith("auth-token")),
  );
}

test("email and password sign-up then sign-in", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("tab", { name: "Create account" }).click();
  await page.getByLabel("Display name").fill(`e2e-pass-${STAMP}`);
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.locator('form button[type="submit"]').click();
  await expect
    .poll(() => tokenPresent(page), { timeout: 20_000, message: "no session after sign-up" })
    .toBe(true);
  await page.waitForURL(/\/$|\/\?/, { timeout: 30_000 });

  // A real sign-out, then the password path on its own.
  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out everywhere" }).click();
  await expect
    .poll(() => tokenPresent(page), { timeout: 20_000, message: "session survived sign-out" })
    .toBe(false);

  // Wrong password first: the error must surface and no session may appear.
  await page.goto("/login");
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password", { exact: true }).fill("not-the-password");
  await page.locator('form button[type="submit"]').click();
  await expect(page.getByText(/invalid login credentials/i)).toBeVisible({ timeout: 20_000 });
  expect(await tokenPresent(page)).toBe(false);

  // Right password: back into the kitchen.
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.locator('form button[type="submit"]').click();
  await expect
    .poll(() => tokenPresent(page), { timeout: 20_000, message: "no session after sign-in" })
    .toBe(true);
  await page.waitForURL(/\/$|\/\?/, { timeout: 30_000 });
});
