import { expect, test } from "@playwright/test";
import { createCook, openFirstBoard } from "./helpers";

/*
 * Two real cooks meet on one board post: A chikas, B answers, A edits and
 * deletes, B flags, both hit the stewards gate. Fresh accounts every run.
 * The suite never opens the planner or Chef Pan, so nothing spends the
 * owner's model credits.
 */

const STAMP = Date.now().toString(36);
const COOK_A = `e2e-alib-${STAMP}`;
const COOK_B = `e2e-bayb-${STAMP}`;
// Unique wording per run so an older leftover thread is never answered by mistake.
const CHIKA = `Trying this Saturday, bagoong ready ${STAMP}`;
const CHIKA_EDITED = `Trying this Saturday, palengke run first ${STAMP}`;
const ANSWER = `Kalabasa is in season, cheap win ${STAMP}`;

test("two cooks chika, answer, edit, flag", async ({ browser }) => {
  test.setTimeout(200_000);
  const a = await createCook(browser, COOK_A);
  const b = await createCook(browser, COOK_B);

  // A finds the board and leaves a chika
  await a.goto("/community");
  await openFirstBoard(a);
  await a.getByLabel("Write a reply").fill(CHIKA);
  await a.getByRole("button", { name: "Chika", exact: true }).click();
  // match the posted paragraph, not the compose box that holds the same words
  await expect(a.locator("p", { hasText: CHIKA }).first()).toBeVisible({ timeout: 10_000 });

  // B answers A directly
  await b.goto("/community");
  await openFirstBoard(b);
  await expect(b.locator("p", { hasText: CHIKA }).first()).toBeVisible({ timeout: 15_000 });
  // Answer the comment that belongs to this run, not an older lookalike.
  const thread = b.locator("li", { hasText: CHIKA }).first();
  await thread.getByRole("button", { name: /Answer this chika/ }).click();
  await b.getByLabel("Write a reply").fill(ANSWER);
  await b.getByRole("button", { name: "Answer", exact: true }).click();
  await expect(b.locator("p", { hasText: ANSWER }).first()).toBeVisible({ timeout: 10_000 });

  // A's bell rings for B's answer (the inbox fetches when the bell opens)
  await a.locator('summary[aria-label="Notifications"]').click();
  await expect(a.getByText(/left a chika on your board/).first()).toBeVisible({ timeout: 15_000 });

  // A edits the own chika inside the quarter hour window
  await a.getByRole("button", { name: "Edit this chika", exact: true }).first().click();
  await a.getByLabel("Edit the chika text").fill(CHIKA_EDITED);
  await a.getByRole("button", { name: "Keep" }).click();
  await expect(a.locator("p", { hasText: CHIKA_EDITED }).first()).toBeVisible({ timeout: 10_000 });

  // B flags the chika
  await b.getByRole("button", { name: /Report this comment/ }).first().click();
  await b.getByLabel("Report reason").fill("Dup of the same board story posted twice.");
  await b.getByRole("button", { name: "Send report" }).click();
  await expect(b.getByText("Sent. The stewards will take a look.")).toBeVisible();

  // cleanup on the page they are already on, both chikas go back
  await b
    .locator("li", { hasText: ANSWER })
    .first()
    .getByRole("button", { name: "Delete this chika" })
    .click();
  await expect(b.locator("p", { hasText: ANSWER })).toHaveCount(0, { timeout: 10_000 });

  await a
    .locator("li", { hasText: CHIKA_EDITED })
    .first()
    .getByRole("button", { name: "Delete this chika" })
    .click();
  await expect(a.locator("p", { hasText: CHIKA_EDITED })).toHaveCount(0, { timeout: 10_000 });

  // A as a regular member cannot open the desk
  await a.goto("/moderation");
  await expect(a.getByText("Stewards only")).toBeVisible();
});
