import { expect, test } from "@playwright/test";
import { createCook } from "./helpers";

/*
 * Kitchen talk is a full-height room now. On a phone the composer must clear
 * the tab bar, and a signed-in cook's message has to come back as an own
 * bubble that can be deleted.
 */

const STAMP = Date.now().toString(36);
const MESSAGE = `e2e kitchen talk ${STAMP}`;

test.describe("phone room", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("the composer clears the tab bar and nothing spills", async ({ page }) => {
    await page.goto("/community/chat");
    await expect(page.getByRole("heading", { name: "Kitchen talk" })).toBeVisible();

    const box = await page.evaluate(() => {
      const input = document.querySelector("#chat-input")!.getBoundingClientRect();
      const tab = document.querySelector('nav[aria-label="Main"]')!.getBoundingClientRect();
      return {
        inputBottom: input.bottom,
        tabTop: tab.top,
        overflow:
          document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });

    expect(box.inputBottom).toBeLessThanOrEqual(box.tabTop);
    expect(box.overflow).toBe(false);
  });
});

test("a signed-in cook posts an own bubble and deletes it", async ({ browser }) => {
  test.setTimeout(240_000);
  const page = await createCook(browser, `e2e-chat-${STAMP}`);

  await page.goto("/community/chat");
  await page.getByLabel("Message").fill(MESSAGE);
  await page.getByRole("button", { name: "Send" }).click();

  const bubble = page.getByText(MESSAGE);
  await expect(bubble).toBeVisible({ timeout: 20_000 });
  const background = await bubble.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(background).toBe("rgb(74, 107, 58)"); // herb: this one is mine

  await page.getByRole("button", { name: "Delete message" }).first().click();
  await expect(page.getByText(MESSAGE)).toHaveCount(0, { timeout: 15_000 });
});
