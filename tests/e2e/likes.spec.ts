import { expect, test } from "@playwright/test";
import { createCook } from "./helpers";

/*
 * The like row has to survive a reload. That is the whole point of this spec:
 * the filled heart has to come back from Postgres through the plan_likes
 * select policy, not from optimistic state.
 */

const STAMP = Date.now().toString(36);

test("a like is saved and loads back after a reload", async ({ browser }) => {
  test.setTimeout(180_000);
  const page = await createCook(browser, `e2e-like-${STAMP}`);

  await page.goto("/community");
  const like = page.getByRole("button", { name: "Like" }).first();
  await expect(like).toBeVisible({ timeout: 30_000 });
  await like.click();

  await expect(page.getByRole("button", { name: "Unlike" }).first()).toHaveAttribute(
    "aria-pressed",
    "true",
    { timeout: 15_000 },
  );

  // Reload: only the database can make the heart stay filled.
  await page.reload();
  const unlike = page.getByRole("button", { name: "Unlike" }).first();
  await expect(unlike).toHaveAttribute("aria-pressed", "true", { timeout: 25_000 });

  // Leave the board as it was found.
  await unlike.click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Like" }).first()).toHaveAttribute(
    "aria-pressed",
    "false",
    { timeout: 25_000 },
  );
});
