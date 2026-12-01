"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import toast from "react-hot-toast";
import Masthead from "@/components/Masthead";
import { ListRowsSkeleton } from "@/components/PageSkeletons";
import Footer from "@/components/Footer";
import { getSignedInUserId } from "@/lib/plans";
import {
  loadPublicPlans,
  toggleLike,
  type BoardSort,
  type PublicPlan,
} from "@/lib/community";
import { BOARD_TAGS } from "@/lib/tags";
import { db } from "@/lib/db";
import { loadBlockedIds } from "@/lib/blocks";
import { useSession } from "@/lib/auth";
import { Share2, Bookmark, Search, Plus, Users } from "lucide-react";
import { savedPostIds, saveBoard, unsaveBoard } from "@/lib/saves";
import { haptic } from "@/lib/haptics";
import { useSaveData } from "@/lib/use-save-data";
import { pesos } from "@/lib/types";
import { shareLink } from "@/lib/share";
import Avatar from "@/components/Avatar";

interface LeaderRow {
  id: string;
  display_name: string;
  xp: number;
  plan_count: number;
  streak_days: number;
  is_private: boolean;
  avatar_url: string | null;
}

function when(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} h ago`;
  return new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" }).format(
    new Date(iso),
  );
}

const SORTS: { value: BoardSort; label: string }[] = [
  { value: "new", label: "Newest" },
  { value: "loved", label: "Most loved" },
  { value: "trending", label: "Trending" },
];

const chip = "min-h-9 shrink-0 rounded-full px-3.5 text-sm font-bold transition-colors";
const chipOn = "bg-herb text-paper";
const chipOff = "bg-paper-deep text-ink-soft active:opacity-70 hover:text-herb";

export default function CommunityPage() {
  const saveData = useSaveData();
  const session = useSession();
  const signedIn = session !== undefined && session !== null && !session.user.is_anonymous;
  const [rows, setRows] = useState<PublicPlan[] | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [scope, setScope] = useState<"all" | "comares" | "mine">("all");
  const [comareIds, setComareIds] = useState<Set<string>>(new Set());
  const [maxBudget, setMaxBudget] = useState(0);
  const [maxDays, setMaxDays] = useState(0);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<BoardSort>("new");
  const [tag, setTag] = useState("");
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [board, setBoard] = useState<LeaderRow[]>([]);
  const [burst, setBurst] = useState<{ id: string; key: number } | null>(null);
  const [shelved, setShelved] = useState<Set<string>>(new Set());
  const [pullDistance, setPullDistance] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const tapAt = useRef(0);
  const pullStart = useRef<number | null>(null);
  const sentinel = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tag");
    if (t) setTag(t);
    try {
      const saved: unknown = JSON.parse(localStorage.getItem("coci.search.recent") ?? "[]");
      if (Array.isArray(saved)) {
        setRecent(saved.filter((s): s is string => typeof s === "string").slice(0, 5));
      }
    } catch {
      // start with an empty history
    }
  }, []);

  const rememberSearch = (value: string) => {
    const clean = value.trim();
    if (clean.length < 2) return;
    setRecent((cur) => {
      const next = [clean, ...cur.filter((q) => q.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
      try {
        localStorage.setItem("coci.search.recent", JSON.stringify(next));
      } catch {
        // history is a convenience, not a requirement
      }
      return next;
    });
  };

  useEffect(() => {
    if (session === undefined) return;
    let alive = true;
    void getSignedInUserId().then(async (uid) => {
      if (!alive) return;
      setUserId(uid);
      const page = await loadPublicPlans(uid, null, sort);
      if (!alive) return;
      setRows(page.rows);
      setNextCursor(page.nextCursor);
      setHasMore(Boolean(page.nextCursor));
      setShelved(await savedPostIds(page.rows.map((l) => l.id), uid));
      const blocked = await loadBlockedIds(uid);
      const sb = db();
      if (uid) {
        void sb
          ?.from("follows")
          .select("following_id")
          .eq("follower_id", uid)
          .then(({ data }) => {
            if (alive && data) {
              setComareIds(new Set(data.map((r) => String(r.following_id))));
            }
          });
      }
      if (sb) {
        void sb
          .from("profiles")
          .select("id, display_name, xp, plan_count, streak_days, is_private, avatar_url")
          .gt("xp", 0)
          .order("xp", { ascending: false })
          .limit(8)
          .then(({ data }) => {
            if (alive && data) {
              setBoard((data as LeaderRow[]).filter((cook) => !blocked.has(cook.id)));
            }
          });
      }
    });
    return () => {
      alive = false;
    };
  }, [session, sort]);

  const shown = rows
    ?.filter((r) => (scope === "mine" && userId ? r.user_id === userId : true))
    .filter((r) => (scope === "comares" ? comareIds.has(r.user_id) : true))
    .filter((r) =>
      maxDays === 1
        ? r.plan.mealPlan.length === 1
        : maxDays === 2
          ? r.plan.mealPlan.length >= 2
          : true,
    )
    .filter((r) =>
      maxBudget > 0 ? r.plan.financialSummary.totalEstimatedCost <= maxBudget : true,
    )
    .filter((r) => (tag ? r.tags.includes(tag) : true))
    .filter((r) =>
      query.trim()
        ? (r.title + " " + (r.cook_name ?? "") + " " + r.tags.join(" "))
            .toLowerCase()
            .includes(query.trim().toLowerCase())
        : true,
    ) ?? null;

  const loadMore = async () => {
    if (loadingMore || !hasMore || !nextCursor) return;
    setLoadingMore(true);
    try {
      const page = await loadPublicPlans(userId, nextCursor, sort);
      setRows((prev) => {
        const seen = new Set((prev ?? []).map((p) => p.id));
        return [...(prev ?? []), ...page.rows.filter((p) => !seen.has(p.id))];
      });
      setNextCursor(page.nextCursor);
      setHasMore(Boolean(page.nextCursor));
      const ids = await savedPostIds(
        page.rows.map((l) => l.id),
        userId,
      );
      setShelved((prev) => new Set([...prev, ...ids]));
    } finally {
      setLoadingMore(false);
    }
  };

  const refreshBoard = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await loadPublicPlans(userId, null, sort);
      setRows(page.rows);
      setNextCursor(page.nextCursor);
      setHasMore(Boolean(page.nextCursor));
      setShelved(await savedPostIds(page.rows.map((l) => l.id), userId));
    } finally {
      setLoadingMore(false);
    }
  };

  // Infinite scroll: the button stays as the no-observer fallback.
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasMore) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) void loadMore();
      },
      { rootMargin: "320px 0px" },
    );
    io.observe(node);
    return () => io.disconnect();
  });

  // Two taps inside the window read as "heart it" like the feeds do.
  const tapCard = (plan: PublicPlan) => {
    const now = Date.now();
    if (now - tapAt.current < 400) {
      tapAt.current = 0;
      setBurst({ id: plan.id, key: now });
      if (!plan.liked) void like(plan);
      return;
    }
    tapAt.current = now;
  };

  const like = async (plan: PublicPlan) => {
    if (!signedIn) {
      toast.error("Sign in to like recipes.");
      return;
    }
    haptic();
    setRows(
      (prev) =>
        prev?.map((r) =>
          r.id === plan.id
            ? {
                ...r,
                liked: !r.liked,
                like_count: r.like_count + (r.liked ? -1 : 1),
              }
            : r,
        ) ?? null,
    );
    try {
      if (userId) await toggleLike(plan.id, userId, plan.liked);
    } catch {
      setRows(
        (prev) =>
          prev?.map((r) =>
            r.id === plan.id
              ? { ...r, liked: plan.liked, like_count: plan.like_count }
              : r,
          ) ?? null,
      );
      toast.error("Could not save the like.");
    }
  };

  return (
    <>
      <Masthead />
      <main
        id="pp-main"
        className="mx-auto w-full max-w-xl pb-2"
        onTouchStart={(e) => {
          if (window.scrollY === 0) pullStart.current = e.touches[0]?.clientY ?? null;
        }}
        onTouchMove={(e) => {
          if (pullStart.current === null) return;
          const delta = (e.touches[0]?.clientY ?? 0) - pullStart.current;
          if (delta > 0) setPullDistance(Math.min(84, delta * 0.5));
        }}
        onTouchEnd={() => {
          if (pullDistance >= 56) void refreshBoard();
          pullStart.current = null;
          setPullDistance(0);
        }}
      >
        {pullDistance > 0 && (
          <p
            aria-live="polite"
            className="pointer-events-none fixed top-16 left-1/2 z-20 -translate-x-1/2 rounded-full bg-card px-4 py-1.5 text-xs font-bold text-mute shadow"
          >
            {pullDistance >= 56 ? "Release to refresh" : "Pull to refresh"}
          </p>
        )}
        {/* Title row: the page name and the two things you do from here. */}
        <section className="flex items-end justify-between gap-3 px-5 pt-5 sm:px-7">
          <div className="min-w-0">
            <h1 className="font-display text-[2rem] leading-tight font-semibold">Community</h1>
            <p className="mt-0.5 text-sm text-mute">
              Plans from cooks here. Double-tap a board to heart it.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1 pb-1">
            <Link
              href="/friends"
              aria-label="My comares"
              title="My comares"
              className="flex size-10 items-center justify-center rounded-full text-ink-soft transition-colors active:bg-paper-deep hover:text-herb"
            >
              <Users className="size-5" aria-hidden="true" />
            </Link>
            <Link
              href="/saved"
              aria-label="Share yours"
              title="Share one of your plans"
              className="flex size-10 items-center justify-center rounded-full bg-herb text-paper transition-opacity active:opacity-70 hover:opacity-90"
            >
              <Plus className="size-5" aria-hidden="true" />
            </Link>
          </div>
        </section>

        {/* Search reads as a field you tap, not a boxed form control. */}
        <div className="relative mt-3 px-5 sm:px-7">
          <Search
            className="pointer-events-none absolute top-1/2 left-8 size-4 -translate-y-1/2 text-mute sm:left-10"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") rememberSearch(query);
            }}
            onBlur={() => rememberSearch(query)}
            placeholder="Search cooks, dishes, tags"
            aria-label="Search the community board"
            className="h-11 w-full rounded-full border-0 bg-paper-deep pr-4 pl-10 text-sm"
          />
        </div>

        {!query.trim() && recent.length > 0 && (
          <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto px-5 sm:px-7">
            <span className="shrink-0 self-center text-[11px] font-bold text-mute">
              Recent
            </span>
            {recent.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setQuery(q)}
                className="min-h-8 shrink-0 rounded-full bg-paper-deep px-3 text-xs font-bold text-ink-soft active:opacity-70"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto px-5 sm:px-7">
          <span className="shrink-0 self-center text-[11px] font-bold text-mute">Try</span>
          {BOARD_TAGS.slice(0, 6).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTag(t)}
              className="min-h-8 shrink-0 rounded-full px-3 text-xs font-bold text-herb active:bg-paper-deep"
            >
              #{t}
            </button>
          ))}
        </div>

        {/* Sort chips. */}
        <div
          className="no-scrollbar mt-3 flex gap-2 overflow-x-auto px-5 pb-1 sm:px-7"
          role="group"
          aria-label="Sort the board"
        >
          {SORTS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={sort === option.value}
              onClick={() => setSort(option.value)}
              className={`${chip} ${sort === option.value ? chipOn : chipOff}`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {/* Whose boards and the three filters, all in one thumb row. */}
        <div
          className="no-scrollbar mt-1.5 flex items-center gap-2 overflow-x-auto px-5 pb-2 sm:px-7"
          role="group"
          aria-label="Whose boards to show"
        >
          {(
            [
              ["all", "Everyone"],
              ["comares", "Comares"],
              ["mine", "Mine"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={scope === value}
              onClick={() => setScope(value)}
              className={`${chip} ${scope === value ? chipOn : chipOff}`}
            >
              {label}
            </button>
          ))}
          <span aria-hidden="true" className="h-5 w-px shrink-0 bg-line" />
          <select
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            aria-label="Filter by tag"
            className="h-9 shrink-0 rounded-full border-0 bg-paper-deep px-3 text-sm font-bold text-ink-soft"
          >
            <option value="">Any tag</option>
            {BOARD_TAGS.map((t) => (
              <option key={t} value={t}>
                #{t}
              </option>
            ))}
          </select>
          <select
            value={maxBudget}
            onChange={(e) => setMaxBudget(Number(e.target.value))}
            aria-label="Filter by budget"
            className="h-9 shrink-0 rounded-full border-0 bg-paper-deep px-3 text-sm font-bold text-ink-soft"
          >
            <option value={0}>Any budget</option>
            <option value={500}>Under ₱500</option>
            <option value={1000}>Under ₱1,000</option>
          </select>
          <select
            value={maxDays}
            onChange={(e) => setMaxDays(Number(e.target.value))}
            aria-label="Filter by days"
            className="h-9 shrink-0 rounded-full border-0 bg-paper-deep px-3 text-sm font-bold text-ink-soft"
          >
            <option value={0}>Any days</option>
            <option value={1}>One day</option>
            <option value={2}>Two days or more</option>
          </select>
        </div>

        {board.length > 0 && (
          <section aria-label="Top cooks" className="border-t border-line py-3">
            <ul className="no-scrollbar flex gap-4 overflow-x-auto px-5 sm:px-7">
              {board.map((cook) => (
                <li key={cook.id} className="w-[68px] shrink-0">
                  <Link
                    href={`/cooks/${cook.id}`}
                    title={`${cook.display_name} · open their kitchen`}
                    className="flex flex-col items-center gap-1.5 active:opacity-70"
                  >
                    <span className="story-ring block rounded-full p-[2.5px]">
                      <Avatar name={cook.display_name} url={cook.avatar_url} size={52} />
                    </span>
                    <span className="block w-[64px] truncate text-center text-[11px] font-bold text-mute">
                      {cook.display_name}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {shown === null ? (
          <div className="px-5 sm:px-7">
            <ListRowsSkeleton rows={4} circle />
          </div>
        ) : shown.length === 0 ? (
          <div className="border-t border-line px-5 py-10 sm:px-7">
            <p className="text-base font-bold">No posts here yet</p>
            <p className="mt-1 text-sm text-mute">
              Save a plan to your kitchen, then tap Share to put it on the board.
            </p>
            <Link
              href="/saved"
              className="mt-4 inline-flex min-h-10 items-center rounded-full bg-herb px-5 text-sm font-bold text-paper active:opacity-70"
            >
              Open my kitchen
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {shown.map((plan, i) => (
              <li
                key={plan.id}
                onClick={() => tapCard(plan)}
                className="animate-rise relative px-5 py-4 sm:px-7"
                style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}
              >
                {burst?.id === plan.id && (
                  <span
                    key={burst.key}
                    aria-hidden="true"
                    className="heart-pop pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
                  >
                    <svg viewBox="0 0 16 16" className="size-20 text-brake">
                      <path
                        d="M8 13.6C4.6 11 2.4 8.9 2.4 6.3 2.4 4.5 3.8 3.2 5.4 3.2c1 0 2 .5 2.6 1.4.6-.9 1.6-1.4 2.6-1.4 1.6 0 3 1.3 3 3.1 0 2.6-2.2 4.7-5.6 7.3Z"
                        fill="currentColor"
                      />
                    </svg>
                  </span>
                )}

                {/* Post header: who cooked, when, and what it cost. */}
                <div className="flex items-center gap-2.5">
                  <Link
                    href={`/cooks/${plan.user_id}`}
                    className="flex min-w-0 items-center gap-2.5 active:opacity-70"
                    title="Open their kitchen"
                  >
                    <Avatar name={plan.cook_name} url={plan.cook_avatar} size={34} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold">
                        {plan.cook_name ?? "A cook here"}
                      </span>
                      <span className="block truncate text-[11px] text-mute">
                        {when(plan.created_at)} · {plan.plan.mealPlan.length}{" "}
                        {plan.plan.mealPlan.length === 1 ? "day" : "days"} · ~
                        {pesos(plan.plan.financialSummary.totalEstimatedCost)}
                      </span>
                    </span>
                  </Link>
                  {plan.visibility === "buddies" && (
                    <span className="ml-auto flex shrink-0 items-center gap-1 rounded-full bg-paper-deep px-2 py-0.5 text-[10px] font-bold text-sun">
                      <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3">
                        <path
                          d="M5 6.5V4.8a3 3 0 0 1 6 0v1.7"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                        />
                        <rect x="3.6" y="6.5" width="8.8" height="6.4" rx="1.4" fill="currentColor" />
                      </svg>
                      comares
                    </span>
                  )}
                </div>

                <h2 className="mt-2.5 text-[15px] leading-snug font-bold">{plan.title}</h2>
                <p className="mt-1 text-sm text-mute">
                  {plan.plan.mealPlan[0]?.meals?.dinner?.name ?? "Nothing set yet"} on the first
                  night
                  {plan.view_count > 0 && <span> · {plan.view_count} views</span>}
                </p>

                {plan.tags.length > 0 && (
                  <p className="mt-1.5 flex flex-wrap gap-x-2 gap-y-1 text-[11px] font-bold text-herb">
                    {plan.tags.map((t) => (
                      <span key={t}>#{t}</span>
                    ))}
                  </p>
                )}

                {/* The photo runs edge to edge on a phone, like a feed. */}
                {plan.photo_url && (
                  <div className="-mx-5 mt-3 sm:mx-0">
                    <Image
                      src={plan.photo_url}
                      alt={`Photo of ${plan.title}`}
                      width={900}
                      height={600}
                      sizes={
                        saveData
                          ? "(max-width: 640px) 50vw, 288px"
                          : "(max-width: 640px) 100vw, 576px"
                      }
                      loading="lazy"
                      className="h-64 w-full object-cover sm:rounded-xl"
                    />
                  </div>
                )}

                {/* Action bar: bare icons and labels, no boxes. */}
                <div className="mt-2 flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => void like(plan)}
                    aria-pressed={plan.liked}
                    aria-label={plan.liked ? "Unlike" : "Like"}
                    className={`flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-colors active:bg-paper-deep ${
                      plan.liked ? "text-brake" : "text-ink-soft hover:text-brake"
                    }`}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4">
                      <path
                        d="M8 13.6C4.6 11 2.4 8.9 2.4 6.3 2.4 4.5 3.8 3.2 5.4 3.2c1 0 2 .5 2.6 1.4.6-.9 1.6-1.4 2.6-1.4 1.6 0 3 1.3 3 3.1 0 2.6-2.2 4.7-5.6 7.3Z"
                        fill={plan.liked ? "currentColor" : "none"}
                        stroke="currentColor"
                        strokeWidth="1.2"
                      />
                    </svg>
                    {plan.like_count}
                  </button>
                  <Link
                    href={`/community/${plan.id}`}
                    className="flex min-h-10 flex-1 items-center justify-center rounded-lg text-xs font-bold text-ink-soft transition-colors active:bg-paper-deep hover:text-herb"
                  >
                    Open the plan
                  </Link>
                  <button
                    type="button"
                    aria-label={`Share the link to ${plan.title}`}
                    title="Copy the link"
                    onClick={async () => {
                      const result = await shareLink({
                        title: plan.title,
                        text: `A meal plan from coci: ${plan.title}`,
                        url: `${window.location.origin}/community/${plan.id}`,
                      });
                      if (result === "copied") toast.success("Link copied. Pass it around.");
                      if (result === "blocked") toast.error("The browser blocked sharing.");
                    }}
                    className="flex size-10 items-center justify-center rounded-lg text-ink-soft transition-colors active:bg-paper-deep hover:text-herb"
                  >
                    <Share2 className="size-4" aria-hidden="true" />
                  </button>
                  {userId && userId !== plan.user_id && (
                    <button
                      type="button"
                      onClick={async () => {
                        const was = shelved.has(plan.id);
                        // optimistic shelf flip
                        setShelved((prev) => {
                          const next = new Set(prev);
                          if (was) next.delete(plan.id);
                          else next.add(plan.id);
                          return next;
                        });
                        haptic();
                        try {
                          if (was) await unsaveBoard(plan.id, userId);
                          else await saveBoard(plan, userId);
                          toast.success(
                            was ? "Taken off the shelf." : "On your want-to-try shelf.",
                          );
                        } catch {
                          toast.error("Could not save that.");
                          setShelved((prev) => {
                            const next = new Set(prev);
                            if (was) next.delete(plan.id);
                            else next.add(plan.id);
                            return next;
                          });
                        }
                      }}
                      aria-pressed={shelved.has(plan.id)}
                      aria-label={shelved.has(plan.id) ? "Take off the shelf" : "Save to try"}
                      title={shelved.has(plan.id) ? "On your want-to-try shelf" : "Save to try"}
                      className={`flex size-10 items-center justify-center rounded-lg transition-colors active:bg-paper-deep ${
                        shelved.has(plan.id)
                          ? "text-sun-deep"
                          : "text-ink-soft hover:text-sun-deep"
                      }`}
                    >
                      <Bookmark
                        className="size-4"
                        aria-hidden="true"
                        fill={shelved.has(plan.id) ? "currentColor" : "none"}
                      />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {shown && shown.length > 0 && hasMore && (
          <div ref={sentinel} className="flex justify-center px-5 py-5">
            <button
              type="button"
              onClick={() => void loadMore()}
              disabled={loadingMore}
              className="min-h-10 rounded-full border border-line px-6 text-sm font-bold transition-colors active:bg-paper-deep hover:border-herb hover:text-herb disabled:opacity-60"
            >
              {loadingMore ? "Bringing more..." : "Load more boards"}
            </button>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
