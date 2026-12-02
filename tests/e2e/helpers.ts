import { expect, type Browser, type Page } from "@playwright/test";

/** Signs up a fresh cook and waits until the session is really on disk. */
export async function createCook(browser: Browser, name: string): Promise<Page> {
  const page = await browser.newPage();
  await page.goto("/login");
  await page.getByRole("tab", { name: "Create account" }).click();
  await page.getByLabel("Display name").fill(name);
  await page.getByLabel("Email").fill(`${name}@e2e.coci.test`);
  await page.getByLabel("Password", { exact: true }).fill("Plums-in-the-basket1!");
  await page.locator('form button[type="submit"]').click();
  await expect
    .poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.endsWith("auth-token"))), {
      timeout: 20_000,
      message: "session never appeared after signup",
    })
    .toBe(true);
  return page;
}

/** Opens the first board card and guarantees the detail route. In dev mode
 * the very first click can land during hydration, so fall back to the href. */
export async function openFirstBoard(page: Page): Promise<void> {
  const link = page.getByRole("link", { name: "Open the plan" }).first();
  await link.waitFor();
  const href = await link.getAttribute("href");
  await link.click();
  try {
    await page.waitForURL(/\/community\/[0-9a-f-]{36}/, { timeout: 8000 });
  } catch {
    await page.goto(href!, { waitUntil: "domcontentloaded" });
  }
  await expectOkDetail(page);
}

async function expectOkDetail(page: Page): Promise<void> {
  const url = page.url();
  if (!/\/community\/[0-9a-f-]{36}/.test(url)) {
    throw new Error(`expected a board detail route, got ${url}`);
  }
}
