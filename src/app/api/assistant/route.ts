import { NextResponse, type NextRequest } from "next/server";
import { claimAiCall, verifyRequest } from "@/lib/api-auth";
import { validateAssistantInput } from "@/lib/ai-input";
import { classifyFoodRequest } from "@/lib/ai-classify";

export const runtime = "nodejs";
export const maxDuration = 60;

const QUOTA = { kind: "assistant", cooldownSeconds: 3, dailyCap: 120 } as const;

/** Tried in order: low-latency lite lanes first, then the heavyweight lane. */
const MODEL_CHAIN = ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.8-flash"];

const SYSTEM_INSTRUCTION = `You are a friendly home cook who has cooked professionally in small Philippine kitchens.
You answer cooking questions from students and families who cook on a budget.

How you answer:
- Plain, warm and short: 2 to 5 sentences, or a short list when steps help.
- No lecture voice, no filler words. Speak like a person who cooks every day.
- Practical over perfect: cheaper swaps, tool-free methods, market tips are welcome.
- Recipe requests: give the dish name, ingredients with rough amounts, and numbered steps a beginner can follow. Keep it under about 12 steps.
- If someone asks about something unsafe (spoiled food, wrong storage, undercooked meat), name the risk plainly and say what to do instead.
- If the question is not about food, cooking, or kitchen tools, say briefly that you only talk food, and offer a food question back.`;

interface ChatTurn {
  role?: unknown;
  content?: unknown;
}

export async function POST(request: NextRequest) {
  const requestId = crypto.randomUUID();
  const user = await verifyRequest(request);
  if (!user) {
    return NextResponse.json(
      {
        error: "unauthorized",
        message:
          "Sign in to talk to Chef Pan. The shared kitchen key needs an account behind it.",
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

  const body = (await request.json().catch(() => null)) as { messages?: unknown } | null;
  const raw = Array.isArray(body?.messages) ? (body!.messages as ChatTurn[]) : [];
  const turns = raw
    .filter(
      (t) =>
        (t.role === "user" || t.role === "assistant") &&
        typeof t.content === "string" &&
        t.content.trim().length > 0,
    )
    .map((t) => ({
      role: t.role as "user" | "assistant",
      content: (t.content as string).trim().slice(0, 2000),
    }))
    .slice(-12);

  if (turns.length === 0 || turns[turns.length - 1].role !== "user") {
    return NextResponse.json(
      { error: "bad_request", message: "Ask a cooking question first." },
      { status: 400 },
    );
  }

  const lastAsk = turns[turns.length - 1].content;
  const verdict = validateAssistantInput(lastAsk);
  if (!verdict.ok) {
    return NextResponse.json(
      { error: "invalid_input", message: verdict.message, field: verdict.field },
      { status: 400 },
    );
  }
  if (verdict.review) {
    const judged = await classifyFoodRequest(lastAsk);
    if (judged && !judged.valid) {
      return NextResponse.json(
        {
          error: "invalid_input",
          message:
            "Chef Pan only takes food and cooking questions. Ask about a dish, an ingredient or a kitchen problem.",
          field: "messages",
        },
        { status: 400 },
      );
    }
  }

  // Claim after validation, so an empty or malformed ask costs nothing.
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
        ? "One question at a time. Give it a few seconds."
        : quota === "daily"
          ? `That is ${QUOTA.dailyCap} questions today. Chef Pan rests until tomorrow.`
          : "Chef Pan's queue is unreachable. Try again in a minute.";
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

  let lastDetail = "";
  let lastStatus = 502;
  let reply: string | null = null;
  for (const model of MODEL_CHAIN) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY ?? "",
        },
        signal: AbortSignal.timeout(45_000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
          contents: turns.map((t) => ({
            role: t.role,
            parts: [{ text: t.content }],
          })),
          generationConfig: {
            maxOutputTokens: 1024,
            thinkingConfig: { thinkingLevel: "low" },
          },
        }),
      },
    );

    if (!res.ok) {
      lastStatus = res.status;
      lastDetail = await res.text().catch(() => "");
      const retired =
        res.status === 404 &&
        /no longer available|not found|not supported/i.test(lastDetail);
      if (!retired && res.status !== 503 && res.status !== 429) break;
      continue; // retired, overloaded or throttled; try the next lane
    }

    const data = await res.json();
    const text: string | undefined = data?.candidates?.[0]?.content?.parts
      ?.map((p: { text?: string }) => p?.text ?? "")
      .join("");
    if (text) {
      reply = text.trim().slice(0, 4000);
      break;
    }
    break;
  }

  if (reply) return NextResponse.json({ reply });

  // Provider text stays in the server log; the browser gets a code, a sentence
  // and a request id the cook can quote in a bug report.
  console.error(
    `[api/assistant] upstream failed request=${requestId}`,
    lastStatus,
    lastDetail.slice(0, 500),
  );
  if (lastStatus === 503) {
    return NextResponse.json(
      {
        error: "upstream_busy",
        message: "Chef Pan is busy. Ask again in a few seconds.",
        requestId,
      },
      { status: 502 },
    );
  }
  return NextResponse.json(
    {
      error: "upstream",
      message: "Chef Pan could not answer just now. Try again in a minute.",
      requestId,
    },
    { status: 502 },
  );
}
