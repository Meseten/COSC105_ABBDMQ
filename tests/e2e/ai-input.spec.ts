import { expect, test } from "@playwright/test";

/*
 * The cheap gate runs in the form before the network, so a guest can see the
 * friendly refusal without an account and without spending an AI slot.
 */

async function addIngredient(page: import("@playwright/test").Page, value: string) {
  const field = page.getByRole("textbox", { name: "What do you already have?" });
  await field.fill(value);
  await field.press("Enter");
}

test("keyboard mash is refused before the request leaves the form", async ({ page }) => {
  await page.goto("/");
  await addIngredient(page, "asdfgh");
  await page.getByRole("button", { name: "Write my meal plan" }).click();
  await expect(page.locator('form [role="alert"]')).toContainText(
    "That doesn't look like a pantry ingredient",
    { timeout: 10_000 },
  );
});

test("a non-food ask gets the food-only sentence", async ({ page }) => {
  await page.goto("/");
  await addIngredient(page, "bitcoin");
  await page.getByRole("button", { name: "Write my meal plan" }).click();
  await expect(page.locator('form [role="alert"]')).toContainText(
    "only plans meals from food",
    { timeout: 10_000 },
  );
});
