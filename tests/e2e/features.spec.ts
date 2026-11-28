import { expect, test } from "@playwright/test";

test("search page answers an empty result honestly", async ({ page }) => {
  await page.goto("/search");
  await expect(page.getByRole("heading", { name: "Look around" })).toBeVisible();
  await page.getByLabel("Search coci").fill("zzzznotathing");
  await expect(page.getByText(/No match for/)).toBeVisible({ timeout: 20_000 });
});

test("pantry shelving survives a reload on this device", async ({ page }) => {
  await page.goto("/pantry");
  await expect(page.getByRole("heading", { name: "Your pantry" })).toBeVisible();
  await page.getByLabel("Ingredient").fill("kalamansi");
  await page.getByLabel("How much").fill("6 pieces");
  await page.getByRole("button", { name: "Shelve it" }).click();
  await expect(page.getByText("kalamansi", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("kalamansi", { exact: true })).toBeVisible();
});

test("reset screen asks for a fresh link without a session", async ({ page }) => {
  await page.goto("/reset-password");
  await expect(page.getByText("This link is stale or already used.")).toBeVisible({
    timeout: 20_000,
  });
});

test("notifications signs the visitor in first", async ({ page }) => {
  await page.goto("/notifications");
  await expect(page.getByRole("heading", { name: "Your bell needs an account" })).toBeVisible({
    timeout: 20_000,
  });
});

test("offline page offers a retry", async ({ page }) => {
  await page.goto("/offline");
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
});
