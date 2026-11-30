"use client";

/**
 * One chat brain for Chef Pan, used by both the /assistant page and the
 * floating dock, so either surface continues the same conversation
 * (session storage keeps it for the visit only - never sent anywhere
 * else, and nothing user-identifying is stored).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { authHeaders } from "./api";

export interface Turn {
  role: "user" | "assistant";
  content: string;
}

const CHAT_KEY = "pantrypal.cookchat.v2";
const KEEP = 40;

export const GREETING: Turn = {
  role: "assistant",
  content:
    "Hi, I am Chef Pan. I cook the way lolas teach: cheap, fast, no waste. Ask me about a dish, an ingredient you are stuck with, or a budget, and I will answer straight.",
};

export const QUICK_ASKS = [
  "What can I make with 2 eggs and leftover rice?",
  "How do I keep sinigang from going bland?",
  "Is it okay to freeze cooked adobo?",
  "Cheapest way to cook for 4 on 300 pesos?",
];

export function useChefChat() {
  const [turns, setTurns] = useState<Turn[] | null>(null);
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(CHAT_KEY);
      const saved: Turn[] = raw ? JSON.parse(raw) : [];
      setTurns(Array.isArray(saved) && saved.length ? saved : [GREETING]);
    } catch {
      setTurns([GREETING]);
    }
  }, []);

  useEffect(() => {
    if (turns === null) return;
    try {
      sessionStorage.setItem(CHAT_KEY, JSON.stringify(turns.slice(-KEEP)));
    } catch {
      // Storage blocked; the chat still lives this visit.
    }
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns]);

  /** Puts the greeting back and forgets the stored history. */
  const clear = useCallback(() => {
    setTurns([GREETING]);
    try {
      sessionStorage.removeItem(CHAT_KEY);
    } catch {
      // nothing stored anyway
    }
  }, []);

  const ask = useCallback(
    async (question: string) => {
      const text = question.trim();
      if (!text || busy) return;
      const history = turns ?? [GREETING];
      setTurns([...history, { role: "user", content: text }]);
      setBusy(true);
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 45_000);
      try {
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(await authHeaders()) },
          body: JSON.stringify({
            messages: [...history, { role: "user", content: text }].slice(-12),
          }),
          signal: controller.signal,
        });
        const body = await res.json();
        if (!res.ok) {
          toast.error(body?.message ?? "Chef Pan is busy. Try again.");
          setTurns(history);
          return text; // handed back so the caller can refill the draft
        }
        setTurns([
          ...history,
          { role: "user", content: text },
          { role: "assistant", content: body.reply },
        ]);
      } catch {
        toast.error(
          controller.signal.aborted
            ? "Chef Pan took too long. Try a shorter question."
            : "Chef Pan is unreachable. Check your connection.",
        );
        setTurns(history);
        return text;
      } finally {
        window.clearTimeout(timeout);
        setBusy(false);
      }
      return "";
    },
    [busy, turns],
  );

  return { turns, busy, ask, clear, bottomRef };
}
