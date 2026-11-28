import { expect, test } from "@playwright/test";

/*
 * Width checks that stay honest: the cook grid changes columns, the phone
 * tab bar appears below lg, the rail stays hidden, and nothing spills
 * sideways at either width.
 */

const SEEDED_COOK = "/cooks/5609fcd3-f999-47ac-8597-f0e360f38634";

async function gridColumns(page: import("@playwright/test").Page): Promise<number> {
  return page
    .locator("main ul.grid")
    .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(" ").length);
}

async function hasSidewaysOverflow(page: import("@playwright/test").Page): Promise<boolean> {
  return page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 1,
  );
}

test.describe("phone width", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("cook grid stays two columns and the five tabs fit", async ({ page }) => {
    await page.goto(SEEDED_COOK);
    await expect(page.getByRole("heading", { name: "Titing Manalili" })).toBeVisible({
      timeout: 20_000,
    });
    expect(await gridColumns(page)).toBe(2);
    expect(await hasSidewaysOverflow(page)).toBe(false);

    const tabs = page.getByRole("navigation", { name: "Main" }).getByRole("link");
    await expect(tabs).toHaveCount(5);
    expect((await tabs.allTextContents()).map((t) => t.trim())).toEqual([
      "Community",
      "Search",
      "Plan",
      "Kitchen",
      "Profile",
    ]);
    await expect(page.getByRole("navigation", { name: "Sections" })).toBeHidden();
  });

  test("the board toolbar does not spill", async ({ page }) => {
    await page.goto("/community");
    await expect(page.getByLabel("Search the community board")).toBeVisible();
    await expect(page.getByLabel("Filter by tag")).toBeVisible();
    expect(await hasSidewaysOverflow(page)).toBe(false);
  });
});

test.describe("tablet width", () => {
  test.use({ viewport: { width: 768, height: 900 } });

  test("cook grid grows to three columns and still shows phone tabs", async ({ page }) => {
    await page.goto(SEEDED_COOK);
    await expect(page.getByRole("heading", { name: "Titing Manalili" })).toBeVisible({
      timeout: 20_000,
    });
    expect(await gridColumns(page)).toBe(3);
    expect(await hasSidewaysOverflow(page)).toBe(false);
    await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Sections" })).toBeHidden();
  });
});
