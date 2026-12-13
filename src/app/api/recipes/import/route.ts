import { NextResponse, type NextRequest } from "next/server";
import { extractRecipe } from "@/lib/gemini";
import { claimAiCall, verifyRequest } from "@/lib/api-auth";
import { validateRecipeImport } from "@/lib/ai-input";
import { fetchRecipeText } from "@/lib/import-url";

export const runtime = "nodejs";
export const maxDuration = 45;

const QUOTA = { kind: "import", cooldownSeconds: 5, dailyCap: 30 } as const;

type ImportBody = { text?: unknown; url?: unknown };

export async function POST(request: NextRequest) {
  const user = await verifyRequest(request);
  if (!user) {
    return NextResponse.json(
      { error: "unauthorized", message: "Sign in to import a recipe." },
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

  const body = (await request.json().catch(() => null)) as ImportBody | null;
  if (!body) {
    return NextResponse.json(
      { error: "bad_request", message: "Send a JSON body with the recipe text." },
      { status: 400 },
    );
  }

  let text = typeof body.text === "string" ? body.text.trim().slice(0, 12_000) : "";
  const url = typeof body.url === "string" ? body.url.trim().slice(0, 2_000) : "";
  if (!text) {
    if (!url) {
      return NextResponse.json(
        {
          error: "invalid_input",
          message: "Paste a recipe link or the recipe text first.",
          field: "text",
        },
        { status: 422 },
      );
    }
    try {
      text = await fetchRecipeText(url);
    } catch (err) {
      return NextResponse.json(
        {
          error: "invalid_input",
          message:
            err instanceof Error
              ? `${err.message} You can paste the recipe text instead.`
              : "Could not open that link. Paste the recipe text instead.",
          field: "url",
        },
        { status: 422 },
      );
    }
  }
  const verdict = validateRecipeImport({ text, url });
  if (!verdict.ok) {
    return NextResponse.json(
      { error: "invalid_input", message: verdict.message, field: verdict.field },
      { status: 422 },
    );
  }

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
        ? "One import at a time. Give it a few seconds."
        : quota === "daily"
          ? `That is ${QUOTA.dailyCap} imports today. The cookbook reopens tomorrow.`
          : "The import queue is unreachable. Try again in a minute.";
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
    const recipe = await extractRecipe(text, url || undefined);
    return NextResponse.json({ recipe });
  } catch (err) {
    console.error("[api/recipes/import] extraction failed", err);
    const notRecipe =
      err instanceof Error && /does not read like a recipe/i.test(err.message);
    return NextResponse.json(
      {
        error: notRecipe ? "invalid_input" : "upstream",
        message: notRecipe
          ? "That text does not read like a recipe. Paste the ingredients and steps."
          : "Could not read that recipe. Try again in a minute.",
      },
      { status: notRecipe ? 422 : 502 },
    );
  }
}
