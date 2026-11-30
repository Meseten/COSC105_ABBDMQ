"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import Masthead from "@/components/Masthead";
import Footer from "@/components/Footer";
import { db } from "@/lib/db";
import { useSession } from "@/lib/auth";
import type { MealPlanResult } from "@/lib/types";
import { pesos } from "@/lib/types";
import Avatar from "@/components/Avatar";

interface BoardHit {
  id: string;
  title: string;
  tags: string[];
  like_count: number;
  created_at: string;
  user_id: string;
  plan: MealPlanResult;
  cook: string | null;
}

interface CookHit {
  id: string;
  display_name: string;
  xp: number;
  plan_count: number;
  avatar_url: string | null;
}

interface RecipeHit {
  id: string;
  title: string;
  minutes: number;
  category: string;
}

type Tab = "all" | "boards" | "cooks" | "recipes";

const RECENT_KEY = "pantrypal.searches.v1";

function readRecent(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? (parsed as unknown[]).filter((s): s is string => typeof s === "string").slice(0, 6)
      : [];
  } catch {
    return [];
  }
}

function remember(term: string): void {
  try {
    const next = [term, ...readRecent().filter((s) => s.toLowerCase() !== term.toLowerCase())];
    localStorage.setItem(RECENT_KEY, JSON.stringify(next.slice(0, 6)));
  } catch {
    // Search still works, it just forgets.
  }
}

/** `%`, `_` and `\` are literal characters in a user's search, not wildcards. */
function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export default function SearchPage() {
  const session = useSession();
  const userId =
    session && !session.user.is_anonymous ? session.user.id : null;
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [boards, setBoards] = useState<BoardHit[] | null>(null);
  const [cooks, setCooks] = useState<CookHit[]>([]);
  const [recipes, setRecipes] = useState<RecipeHit[]>([]);
  const [recent, setRecent] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setRecent(readRecent());
    const q = new URLSearchParams(window.location.search).get("q");
    if (q) {
      setQuery(q);
      inputRef.current?.focus();
    }
  }, []);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setBoards(null);
      setCooks([]);
      setRecipes([]);
      return;
    }
    let alive = true;
    setBusy(true);
    const timer = window.setTimeout(async () => {
      const sb = db();
      if (!sb) {
        if (alive) {
          setBoards([]);
          setBusy(false);
        }
        return;
      }
      const pattern = `%${escapeIlike(term)}%`;
      const recipeRequest = userId
        ? sb
            .from("personal_recipes")
            .select("id, title, minutes, category")
            .eq("user_id", userId)
            .ilike("title", pattern)
            .limit(12)
        : Promise.resolve({ data: [] as RecipeHit[], error: null });
      const [boardRes, cookRes, recipeRes] = await Promise.all([
        sb.rpc("search_boards", { p_term: term, p_like: pattern }),
        sb.rpc("search_cooks", { p_term: term, p_like: pattern }),
        recipeRequest,
      ]);
      if (!alive) return;
      if (boardRes.error) console.error("Board search failed", boardRes.error.message);
      if (cookRes.error) console.error("Cook search failed", cookRes.error.message);
      const posts = (boardRes.data ?? []) as Record<string, unknown>[];
      const unique = new Map<string, Record<string, unknown>>();
      for (const p of posts) unique.set(String(p.id), p);
      const ownerIds = [...new Set([...unique.values()].map((p) => String(p.user_id)))];
      let names = new Map<string, string>();
      if (ownerIds.length) {
        const { data: people } = await sb
          .from("profiles")
          .select("id, display_name")
          .in("id", ownerIds);
        names = new Map((people ?? []).map((p) => [String(p.id), String(p.display_name ?? "")]));
      }
      setBoards(
        [...unique.values()].map((p) => ({
          id: String(p.id),
          title: String(p.title ?? "A board"),
          tags: Array.isArray(p.tags) ? (p.tags as string[]) : [],
          like_count: Number(p.like_count ?? 0),
          created_at: String(p.created_at ?? ""),
          user_id: String(p.user_id ?? ""),
          plan: p.plan as MealPlanResult,
          cook: names.get(String(p.user_id)) ?? null,
        })),
      );
      setCooks((cookRes.data ?? []) as CookHit[]);
      setRecipes((recipeRes.data ?? []) as RecipeHit[]);
      setBusy(false);
    }, 260);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query, userId]);

  const total = (boards?.length ?? 0) + cooks.length + recipes.length;
  const showBoards = tab === "all" || tab === "boards";
  const showCooks = tab === "all" || tab === "cooks";
  const showRecipes = tab === "all" || tab === "recipes";

  const hint = useMemo(
    () =>
      query.trim().length < 2
        ? "Type at least two letters: a dish, a cook, a tag like adobo or budget."
        : busy
          ? "Looking through the kitchen..."
          : `${total} ${total === 1 ? "match" : "matches"} for “${query.trim()}”`,
    [query, busy, total],
  );

  return (
    <>
      <Masthead />
      <main id="pp-main" className="mx-auto max-w-3xl px-5 pb-16 sm:px-8">
        <section className="py-8">
          <h1 className="flex items-center gap-2 font-display text-3xl font-semibold">
            <Search className="size-7 text-herb" aria-hidden="true" />
            Look around
          </h1>
          <p className="mt-1 text-sm text-mute">
            Boards, cooks and your own recipes in one search. Tags count too.
          </p>
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              const term = query.trim();
              if (term.length < 2) return;
              remember(term);
              setRecent(readRecent());
              window.history.replaceState(null, "", `/search?q=${encodeURIComponent(term)}`);
            }}
            className="mt-4"
          >
            <label htmlFor="site-search" className="sr-only">
              Search coci
            </label>
            <input
              id="site-search"
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="adobo, Maria, budget week..."
              className="h-12 w-full px-4 text-base"
              autoComplete="off"
            />
          </form>
          {recent.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-mute">
              <span>Recent</span>
              {recent.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setQuery(r)}
                  className="rounded-full border border-line bg-card px-3 py-1 font-bold transition-colors hover:border-herb hover:text-herb"
                >
                  {r}
                </button>
              ))}
            </div>
          )}
        </section>

        <div className="mb-4 flex flex-wrap gap-1 rounded-sm bg-paper-deep p-1" role="tablist" aria-label="What to search">
          {(
            [
              ["all", "Everything"],
              ["boards", `Boards ${boards?.length ?? 0}`],
              ["cooks", `Cooks ${cooks.length}`],
              ["recipes", `Recipes ${recipes.length}`],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              className={`min-h-10 flex-1 rounded-sm px-3 text-sm font-bold transition-colors ${
                tab === value ? "bg-card text-herb" : "text-mute hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <p aria-live="polite" className="mb-4 text-sm text-mute">
          {hint}
        </p>

        {showBoards && (boards?.length ?? 0) > 0 && (
          <section className="mb-6">
            <h2 className="font-display text-xl font-semibold">Boards</h2>
            <ul className="mt-2 grid gap-3 sm:grid-cols-2">
              {boards!.map((b) => (
                <li key={b.id} className="index-card p-4">
                  <Link
                    href={`/community/${b.id}`}
                    className="font-display text-lg font-semibold transition-colors hover:text-herb"
                  >
                    {b.title}
                  </Link>
                  <p className="mt-1 text-xs text-mute">
                    {b.cook ?? "A cook"} · {b.plan?.mealPlan?.length ?? 0} days ·{" "}
                    {pesos(b.plan?.financialSummary?.totalEstimatedCost ?? 0)} · {b.like_count}{" "}
                    likes
                  </p>
                  {b.tags.length > 0 && (
                    <p className="mt-2 flex flex-wrap gap-1">
                      {b.tags.map((t) => (
                        <span key={t} className="rounded bg-paper-deep px-2 py-0.5 text-[11px] font-bold">
                          #{t}
                        </span>
                      ))}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {showCooks && cooks.length > 0 && (
          <section className="mb-6">
            <h2 className="font-display text-xl font-semibold">Cooks</h2>
            <ul className="mt-2 index-card divide-y divide-line">
              {cooks.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/cooks/${c.id}`}
                    className="flex min-h-12 items-center gap-3 px-4 py-2 transition-colors hover:bg-paper-deep"
                  >
                    <Avatar name={c.display_name} url={c.avatar_url} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{c.display_name}</span>
                      <span className="block text-xs text-mute">
                        Level from {c.xp} xp · {c.plan_count} plans
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {showRecipes && recipes.length > 0 && (
          <section className="mb-6">
            <h2 className="font-display text-xl font-semibold">Your recipes</h2>
            <ul className="mt-2 index-card divide-y divide-line">
              {recipes.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/recipes/${r.id}`}
                    className="flex min-h-12 items-center justify-between gap-3 px-4 py-2 transition-colors hover:bg-paper-deep"
                  >
                    <span className="text-sm font-bold">{r.title}</span>
                    <span className="text-xs text-mute">
                      {r.minutes} min · {r.category}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {query.trim().length >= 2 && !busy && total === 0 && (
          <div className="index-card p-6">
            <p className="font-display text-xl font-semibold">No match for “{query.trim()}”</p>
            <p className="mt-2 text-sm text-mute">
              Try a shorter word, or browse the{" "}
              <Link href="/community" className="font-bold text-herb underline underline-offset-4">
                community board
              </Link>
              .
            </p>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
