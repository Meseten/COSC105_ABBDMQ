import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { createCook } from "./helpers";

/*
 * S1's quota half, proven without spending a Gemini generation: the same cook
 * claims twice, and the second claim must be refused by the cooldown. The kind
 * is unique per run, so the plan and Chef Pan counters are never touched.
 */

const STAMP = Date.now().toString(36);
const KIND = `e2e-quota-${STAMP}`;

/** The two public Supabase values the browser already receives. */
function publicEnv(name: string): string {
  const fromEnv = process.env[name];
  if (fromEnv) return fromEnv;
  const file = readFileSync(path.join(process.cwd(), ".env.local"), "utf8");
  const pattern = new RegExp(`^\\s*${name}\\s*=\\s*(.*)$`);
  for (const line of file.split(/\r?\n/)) {
    const match = line.match(pattern);
    if (match) return match[1].trim().replace(/^["']|["']$/g, "");
  }
  throw new Error(`${name} is not set in the environment or .env.local`);
}

/** The access token Supabase stored for the signed-in cook. */
async function accessToken(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const key = Object.keys(localStorage).find(
      (k) => k.startsWith("sb-") && k.endsWith("-auth-token"),
    );
    if (!key) return null;
    try {
      const raw = JSON.parse(localStorage.getItem(key) ?? "null") as {
        access_token?: unknown;
      } | null;
      return raw && typeof raw.access_token === "string" ? raw.access_token : null;
    } catch {
      return null;
    }
  });
}

test("a cook's second AI claim is refused by the cooldown", async ({ browser, request }) => {
  test.setTimeout(180_000);
  const url = publicEnv("NEXT_PUBLIC_SUPABASE_URL").replace(/\/$/, "");
  const anonKey = publicEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");

  const page = await createCook(browser, `e2e-quota-${STAMP}`);
  await expect
    .poll(async () => (await accessToken(page)) !== null, {
      timeout: 20_000,
      message: "no Supabase access token in storage",
    })
    .toBe(true);

  const token = await accessToken(page);
  if (!token) throw new Error("signed in without a token");

  const claim = () =>
    request.post(`${url}/rest/v1/rpc/claim_ai_call`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
      data: { p_kind: KIND, p_cooldown_seconds: 60, p_daily_cap: 5 },
    });

  const first = await claim();
  expect(first.status()).toBe(200);
  expect(await first.json()).toBe("ok");

  const second = await claim();
  expect(second.status()).toBe(200);
  expect(await second.json()).toBe("cooldown");
});

test("an empty pantry is rejected before a plan slot is claimed", async ({
  browser,
  request,
}) => {
  test.setTimeout(180_000);
  const url = publicEnv("NEXT_PUBLIC_SUPABASE_URL").replace(/\/$/, "");
  const anonKey = publicEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");

  const page = await createCook(browser, `e2e-quota-empty-${STAMP}`);
  await expect
    .poll(async () => (await accessToken(page)) !== null, {
      timeout: 20_000,
      message: "no Supabase access token in storage",
    })
    .toBe(true);

  const token = await accessToken(page);
  if (!token) throw new Error("signed in without a token");

  const rejected = await request.post("/api/plan", {
    headers: { Authorization: `Bearer ${token}` },
    data: { ingredients: [], days: 2 },
  });
  expect(rejected.status()).toBe(400);
  expect((await rejected.json()).error).toBe("bad_request");

  // The route claims a slot only after validation. If this 400 had claimed one,
  // the cooldown it set would refuse the claim below; "ok" proves the counter
  // and last_at are untouched.
  const after = await request.post(`${url}/rest/v1/rpc/claim_ai_call`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
    data: { p_kind: "plan", p_cooldown_seconds: 60, p_daily_cap: 40 },
  });
  expect(after.status()).toBe(200);
  expect(await after.json()).toBe("ok");
});

test("an exhausted plan slot is refused by the route before Gemini runs", async ({
  browser,
  request,
}) => {
  test.setTimeout(180_000);
  const url = publicEnv("NEXT_PUBLIC_SUPABASE_URL").replace(/\/$/, "");
  const anonKey = publicEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY");

  const page = await createCook(browser, `e2e-quota-spent-${STAMP}`);
  await expect
    .poll(async () => (await accessToken(page)) !== null, {
      timeout: 20_000,
      message: "no Supabase access token in storage",
    })
    .toBe(true);

  const token = await accessToken(page);
  if (!token) throw new Error("signed in without a token");

  // Spend the plan slot the same way the route would, with a cooldown long
  // enough that the route's own 8 s claim has to see it.
  const spend = await request.post(`${url}/rest/v1/rpc/claim_ai_call`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
    data: { p_kind: "plan", p_cooldown_seconds: 60, p_daily_cap: 40 },
  });
  expect(spend.status()).toBe(200);
  expect(await spend.json()).toBe("ok");

  // A valid body, so the only thing that can stop it is the quota claim. A 429
  // proves the route reached claimAiCall and returned before generatePlan.
  const plan = await request.post("/api/plan", {
    headers: { Authorization: `Bearer ${token}` },
    data: { ingredients: ["rice", "eggs"], days: 1, servings: 2 },
  });
  expect(plan.status()).toBe(429);
  const body = await plan.json();
  expect(body.error).toBe("rate_limited");
  expect(body.message).toContain("One plan at a time");
});
