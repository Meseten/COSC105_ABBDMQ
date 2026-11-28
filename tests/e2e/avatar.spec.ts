import { expect, test } from "@playwright/test";
import { createCook } from "./helpers";

/*
 * The avatar path is a real storage upload plus a profiles.avatar_url write.
 * A reload after upload proves the photo came back from the database, and a
 * remove proves the reverse write works too.
 */

const STAMP = Date.now().toString(36);
const COOK = `e2e-avatar-${STAMP}`;

test("a signed-in cook uploads and removes a profile photo", async ({ browser }) => {
  test.setTimeout(180_000);
  const page = await createCook(browser, COOK);

  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Your photo" })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByAltText(/profile photo/)).toHaveCount(0);

  await page.getByLabel("Profile photo").setInputFiles("mascot-v4-small.png");
  await expect(page.getByAltText(/profile photo/).first()).toBeVisible({
    timeout: 30_000,
  });

  // Reload: the avatar_url row must be what brings it back.
  await page.reload();
  await expect(page.getByAltText(/profile photo/).first()).toBeVisible({
    timeout: 20_000,
  });
  // The masthead reads the same profile, so the photo shows there too.
  await expect(page.locator("header").getByAltText(/profile photo/)).toBeVisible();

  // Remove clears the column and best-effort deletes the file.
  await page.getByRole("button", { name: "Remove photo" }).click();
  await expect(page.getByAltText(/profile photo/)).toHaveCount(0, { timeout: 20_000 });
  await page.reload();
  await expect(page.getByAltText(/profile photo/)).toHaveCount(0, { timeout: 20_000 });
});
