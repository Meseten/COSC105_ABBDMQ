import { NextResponse, type NextRequest } from "next/server";
import { generatePlan } from "@/lib/gemini";
import { claimAiCall, verifyRequest } from "@/lib/api-auth";
import { validatePlanInput } from "@/lib/ai-input";
import { classifyFoodRequest } from "@/lib/ai-classify";
import type { PlanRequest } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const QUOTA = { kind: "plan", cooldownSeconds: 8, dailyCap: 40 } as const;

type PlanBody = {
  ingredients?: unknown;
  avoid?: unknown;
  servings?: unknown;
  days?: unknown;
  budgetAmount?: unknown;
  diet?: unknown;
  cuisine?: unknown;
  notes?: unknown;
};

function toStringArray(v: unknown, maxItems: number, maxLen: number): string[] {
  const list = Array.isArray(v) ? v : typeof v === "string" ? [v] : [];
  return list
    .filter((s): s is string => typeof s === "string")
    .map((s) => s.trim().replace(/\s+/g, " "))
    .filter(Boolean)
    .slice(0, maxItems)
    .map((s) => s.slice(0, maxLen));
}

function toInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? parseInt(v, 10) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function invalid(message: string) {
  return NextResponse.json({ error: "bad_request", message }, { status: 400 });
}

function invalidInput(message: string, field?: string) {
  return NextResponse.json(
    { error: "invalid_input", message, ...(field ? { field } : {}) },
    { status: 400 },
  );
}

export async function POST(request: NextRequest) {
  const requestId = crypto.randomUUID();
  const user = await verifyRequest(request);
  if (!user) {
    return NextResponse.json(
      {
        error: "unauthorized",
        message:
          "Sign in to draft a plan. The cooking key is shared, so every plan needs an account behind it.",
      },
      { status: 401 },
    );
  }

  if (!process.env.GEMINI_API_KEY) {
    return NextResponse.json(
      {
        error: "not_configured",
        message:
          "The server has no Gemini API key yet. Add GEMINI_API_KEY to .env.local and restart the app.",
      },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => null)) as PlanBody | null;
  if (!body) return invalid("Send a JSON body.");

  const ingredients = toStringArray(body.ingredients, 60, 40);
  if (ingredients.length < 1) {
    return invalid("Tell me at least one pantry ingredient you already have.");
  }
  const avoid = toStringArray(body.avoid, 30, 40);
  const diet = typeof body.diet === "string" ? body.diet.trim().slice(0, 40) : "";
  const cuisine =
    typeof body.cuisine === "string" ? body.cuisine.trim().slice(0, 40) : "";
  const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 500) : "";
  const servings = toInt(body.servings, 1, 12, 2);
  const days = toInt(body.days, 1, 7, 3);
  const budgetRaw =
    typeof body.budgetAmount === "string" ? parseFloat(body.budgetAmount) : body.budgetAmount;
  const budgetAmount =
    typeof budgetRaw === "number" && Number.isFinite(budgetRaw) && budgetRaw > 0
      ? Math.min(100000, Math.round(budgetRaw))
      : null;

  // Reject mash, non-food text and prompt injection before the quota is
  // touched, so a bad request costs neither a slot nor a Gemini call.
  const verdict = validatePlanInput({ ingredients, avoid, notes, diet, cuisine });
  if (!verdict.ok) {
    return invalidInput(verdict.message, verdict.field);
  }

  // Only the unknown-but-plausible cases pay for a model call. Obvious mash,
  // non-food text and injection were already refused above, before quota.
  if (verdict.review) {
    const judged = await classifyFoodRequest(
      [
        `Ingredients: ${ingredients.join(", ")}`,
        `Avoid: ${avoid.length ? avoid.join(", ") : "none"}`,
        `Diet: ${diet || "none"}`,
        `Cuisine: ${cuisine || "any"}`,
        `Notes: ${notes || "none"}`,
      ].join("\n"),
    );
    if (judged && !judged.valid) {
      return invalidInput(
        "That doesn't look like food. List real ingredients you have.",
        "ingredients",
      );
    }
  }

  const planRequest: PlanRequest = {
    ingredients,
    avoid,
    servings,
    days,
    diet,
    cuisine,
    notes,
    budgetAmount,
  };

  // Claim only after the request is known good, so a malformed body never
  // costs the cook a slot.
  const quota = await claimAiCall(user, QUOTA.kind, QUOTA.cooldownSeconds, QUOTA.dailyCap);
  if (quota !== "ok") {
    if (quota === "denied") {
      return NextResponse.json(
        { error: "unauthorized", message: "Your session expired. Sign in again." },
        { status: 401 },
      );
    }
    const message =
      quota === "cooldown"
        ? "One plan at a time. Give it a few seconds."
        : quota === "daily"
          ? `That is ${QUOTA.dailyCap} plans today. The kitchen reopens tomorrow.`
          : "The kitchen queue is unreachable. Try again in a minute.";
    const error =
      quota === "cooldown"
        ? "rate_limited"
        : quota === "daily"
          ? "daily_limit"
          : "quota_unavailable";
    return NextResponse.json(
      { error, message },
      { status: quota === "unavailable" ? 503 : 429 },
    );
  }

  try {
    const plan = await generatePlan(planRequest);
    return NextResponse.json({ plan });
  } catch (err) {
    // Provider detail stays in the log; the browser gets a code, a sentence and
    // a request id the cook can quote in a bug report.
    console.error(`[api/plan] generation failed request=${requestId}`, err);
    return NextResponse.json(
      {
        error: "upstream",
        message: "Could not finish the plan. Try again in a minute.",
        requestId,
      },
      { status: 502 },
    );
  }
}
