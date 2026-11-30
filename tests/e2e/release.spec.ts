import { expect, test } from "@playwright/test";

const SEEDED_PLAN = "32880e21-924e-4169-8114-b77a03376866";

test("health reports Supabase as reachable", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, supabase: "reachable" });
  expect(res.headers()["cache-control"]).toBe("no-store");
});

test("a shared board link advertises its OG image", async ({ request }) => {
  const page = await request.get(`/community/${SEEDED_PLAN}`);
  expect(page.ok()).toBe(true);
  expect(await page.text()).toContain(`/community/${SEEDED_PLAN}/opengraph-image`);

  const image = await request.get(`/community/${SEEDED_PLAN}/opengraph-image`);
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toContain("image/png");
});

test("the client error sink refuses a foreign origin", async ({ request }) => {
  const res = await request.post("/api/client-error", {
    data: { message: "spec" },
    headers: { origin: "https://evil.example" },
  });
  expect(res.status()).toBe(403);
});
