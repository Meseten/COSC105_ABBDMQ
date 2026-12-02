import { expect, test } from "@playwright/test";
import { createCook, openFirstBoard } from "./helpers";

/*
 * A real signed-in cook exercises the database write paths added with the
 * features: pantry row, grocery tick, and an owner edit on a board post.
 * Every step is checked after a reload, so a lucky optimistic UI cannot pass.
 */

const STAMP = Date.now().toString(36);
const COOK = `e2e-writes-${STAMP}`;
const ITEM = `e2e kangkong ${STAMP}`;
const POST_TITLE = `e2e board ${STAMP}`;
const EDITED_TITLE = `e2e board edited ${STAMP}`;

test("writes reach the database: pantry, grocery tick, post edit", async ({ browser }) => {
  test.setTimeout(300_000);
  const page = await createCook(browser, COOK);

  // Pantry: insert, reload, still on the shelf from the account.
  await page.goto("/pantry");
  await page.getByLabel("Ingredient").fill(ITEM);
  await page.getByLabel("How much").fill("2 bundles");
  await page.getByRole("button", { name: "Shelve it" }).click();
  await expect(page.getByText(ITEM, { exact: true })).toBeVisible({ timeout: 15_000 });
  await page.reload();
  await expect(page.getByText(ITEM, { exact: true })).toBeVisible({ timeout: 15_000 });

  // Copy a board that carries a shopping list into this cook's kitchen.
  await page.goto("/community");
  await openFirstBoard(page);
  await page.getByRole("button", { name: "Copy to my kitchen" }).click();
  await expect(page.getByText("Copied to your kitchen.")).toBeVisible({ timeout: 15_000 });

  // The profile tiles read those same rows back, not dashes or a failed read.
  await page.goto("/profile");
  const pantryTile = page.getByRole("link", { name: /pantry items/ });
  await expect(pantryTile).toBeVisible({ timeout: 20_000 });
  await expect
    .poll(async () => Number((await pantryTile.innerText()).match(/\d+/)?.[0] ?? 0), {
      timeout: 20_000,
      message: "pantry count never became a real number",
    })
    .toBeGreaterThan(0);
  const recipeTile = page.getByRole("link", { name: /^\d+\s+recipes?$/ });
  await expect
    .poll(async () => Number((await recipeTile.innerText()).match(/\d+/)?.[0] ?? 0), {
      timeout: 20_000,
      message: "recipe count never became a real number",
    })
    .toBeGreaterThan(0);
  await expect(page.getByText(/Some kitchen counts did not load/)).toHaveCount(0);

  // Grocery: tick the first line, then reload to prove the row was saved.
  await page.goto("/groceries");
  const firstLine = page.locator("ul.index-card button[aria-pressed]").first();
  await expect(firstLine).toBeVisible({ timeout: 20_000 });
  await firstLine.click();
  await expect(firstLine).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.locator("ul.index-card button[aria-pressed]").first()).toHaveAttribute(
    "aria-pressed",
    "true",
    { timeout: 20_000 },
  );

  // Share the copied plan, then edit its title as the owner.
  await page.goto("/saved");
  await page.getByRole("button", { name: "Share", exact: true }).first().click();
  await page.getByLabel("Title it").fill(POST_TITLE);
  const popupPromise = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Post it" }).click();
  const detail = await popupPromise;
  await detail.waitForLoadState("domcontentloaded");
  await expect(detail.getByRole("heading", { name: POST_TITLE })).toBeVisible({
    timeout: 20_000,
  });

  await detail.getByRole("button", { name: "Edit my post" }).click();
  await detail.getByLabel("Title", { exact: true }).fill(EDITED_TITLE);
  await detail.getByRole("button", { name: "Save changes" }).click();
  await expect(detail.getByRole("heading", { name: EDITED_TITLE })).toBeVisible({
    timeout: 15_000,
  });

  // The reload is the point: the edit came back from Postgres, not state.
  await detail.reload();
  await expect(detail.getByRole("heading", { name: EDITED_TITLE })).toBeVisible({
    timeout: 20_000,
  });

  // Cleanup: post and pantry row go, so the board and shelf stay tidy.
  detail.on("dialog", (dialog) => void dialog.accept());
  await detail.getByRole("button", { name: "Delete my post" }).click();
  // The page sends the cook back to the board after a successful delete.
  await expect(detail).toHaveURL(/\/community$/, { timeout: 20_000 });
  await expect(detail.getByText(POST_TITLE)).toHaveCount(0, { timeout: 10_000 });

  await page.goto("/pantry");
  await page.getByRole("button", { name: `Remove ${ITEM}` }).click();
  await expect(page.getByText(ITEM, { exact: true })).toHaveCount(0, { timeout: 15_000 });
});
