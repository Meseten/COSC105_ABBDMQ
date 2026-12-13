import { expect, test } from "@playwright/test";
import { createCook } from "./helpers";

/*
 * The comares page is rows now, not cards. A guest gets the gate, a signed-in
 * cook can move between the three lists, follow someone, and let them go again.
 */

const STAMP = Date.now().toString(36);

test("a guest gets the sign-in gate", async ({ page }) => {
  await page.goto("/friends");
  await expect(page.getByRole("heading", { name: "Meet your comares" })).toBeVisible();
  // The header and the gate both offer sign-in; the gate is the one under test.
  await expect(
    page.locator("#pp-main").getByRole("link", { name: "Sign in" }),
  ).toBeVisible();
  await expect(page.getByRole("tab")).toHaveCount(0);
});

test("a cook can switch lists, follow and unfollow", async ({ browser }) => {
  test.setTimeout(240_000);
  const page = await createCook(browser, `e2e-friends-${STAMP}`);

  await page.goto("/friends");
  await expect(page.getByRole("heading", { name: "Your comares" })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByRole("tab")).toHaveCount(4);

  const follow = page.getByRole("button", { name: /^Follow / }).first();
  await expect(follow).toBeVisible({ timeout: 30_000 });
  const label = (await follow.getAttribute("aria-label")) ?? "";
  const name = label.replace(/^Follow\s+/, "");

  await follow.click();
  await expect(page.getByText(`Added ${name} to your comares.`)).toBeVisible({
    timeout: 15_000,
  });
  // The followed cook leaves the discover list right away.
  await expect(page.getByRole("button", { name: `Follow ${name}` })).toHaveCount(0);

  await page.getByRole("tab", { name: "My comares" }).click();
  const following = page.getByRole("button", { name: "Following" }).first();
  await expect(following).toBeVisible({ timeout: 20_000 });

  await following.click();
  await expect(page.getByText("No one in your comares yet")).toBeVisible({
    timeout: 20_000,
  });
});
