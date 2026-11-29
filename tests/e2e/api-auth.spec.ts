import { expect, test } from "@playwright/test";

/*
 * S1 in SECURITY.md: the AI routes are no longer open. Both answer 401 with a
 * sentence the UI can show before any key is touched.
 */

test("the plan route refuses a signed-out call", async ({ request }) => {
  const res = await request.post("/api/plan", {
    data: { ingredients: ["rice", "eggs"], days: 1 },
  });
  expect(res.status()).toBe(401);
  const body = await res.json();
  expect(body.error).toBe("unauthorized");
  expect(body.message).toContain("Sign in");
});

test("the assistant route refuses a signed-out call", async ({ request }) => {
  const res = await request.post("/api/assistant", {
    data: { messages: [{ role: "user", content: "what can I cook" }] },
  });
  expect(res.status()).toBe(401);
  const body = await res.json();
  expect(body.error).toBe("unauthorized");
});
