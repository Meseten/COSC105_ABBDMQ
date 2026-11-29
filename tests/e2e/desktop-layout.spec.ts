import { expect, test } from "@playwright/test";

/*
 * The rail owns the left gutter through body padding, and every page column
 * centers in what is left. These checks fail if a page starts hugging the rail
 * again with dead air on the right.
 */

test.describe("desktop layout", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("the rail owns the gutter and a narrow page centers in the rest", async ({ page }) => {
    await page.goto("/friends");
    await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();

    const box = await page.evaluate(() => {
      const main = document.querySelector("main")!.getBoundingClientRect();
      const rail = document
        .querySelector('nav[aria-label="Sections"]')!
        .getBoundingClientRect();
      const header = document.querySelector("header")!.getBoundingClientRect();
      return {
        bodyPadLeft: parseFloat(getComputedStyle(document.body).paddingLeft),
        railRight: rail.right,
        railTop: rail.top,
        headerLeft: header.left,
        headerBottom: header.bottom,
        mainLeft: main.left,
        mainRight: main.right,
        vw: innerWidth,
        overflow:
          document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });

    expect(box.bodyPadLeft).toBe(240);
    expect(box.railRight).toBe(240);
    expect(box.headerLeft).toBe(240);
    expect(Math.abs(box.railTop - (box.headerBottom - 1))).toBeLessThanOrEqual(1);
    // Equal air left and right of the column.
    const leftGap = box.mainLeft - box.railRight;
    const rightGap = box.vw - box.mainRight;
    expect(Math.abs(leftGap - rightGap)).toBeLessThanOrEqual(1);
    expect(box.overflow).toBe(false);
  });

  test("the community feed keeps the same centered column", async ({ page }) => {
    await page.goto("/community");
    await expect(page.getByLabel("Search the community board")).toBeVisible();

    const gaps = await page.evaluate(() => {
      const main = document.querySelector("main")!.getBoundingClientRect();
      const rail = document
        .querySelector('nav[aria-label="Sections"]')!
        .getBoundingClientRect();
      return { left: main.left - rail.right, right: innerWidth - main.right };
    });

    expect(Math.abs(gaps.left - gaps.right)).toBeLessThanOrEqual(1);
  });
});
