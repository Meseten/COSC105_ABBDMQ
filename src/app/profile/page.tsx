"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import Masthead from "@/components/Masthead";
import BackButton from "@/components/BackButton";
import Footer from "@/components/Footer";
import Avatar from "@/components/Avatar";
import KitchenStats from "@/components/KitchenStats";
import WeeklyRecap from "@/components/WeeklyRecap";
import { BoardsGridSkeleton, ProfileSkeleton, Bar } from "@/components/PageSkeletons";
import { signOut, useProfile, useSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadCrewCounts } from "@/lib/social";
import { loadPlans } from "@/lib/plans";
import { loadPantry } from "@/lib/pantry";
import type { SavedPlan } from "@/lib/types";
import { useSaveData } from "@/lib/use-save-data";
import { useEffect, useState } from "react";
import {
  BookOpen,
  Check,
  ChevronRight,
  CircleHelp,
  CookingPot,
  Heart,
  Lock,
  LogOut,
  NotebookPen,
  PackageOpen,
  RotateCcw,
  Settings,
  ShoppingCart,
  Users,
} from "lucide-react";

const BADGES: { code: string; name: string; hint: string }[] = [
  { code: "first-plate", name: "First plate", hint: "Saved your very first plan." },
  { code: "week-runner", name: "Week runner", hint: "Five plans saved." },
  { code: "home-chef", name: "Home chef", hint: "Ten plans saved." },
  { code: "streak-iii", name: "Three in a row", hint: "Planned three days straight." },
  { code: "streak-vii", name: "Full week", hint: "Seven days straight of planning." },
  { code: "first-share", name: "Board poster", hint: "Shared a plan with the community." },
  { code: "crew-v", name: "Comare magnet", hint: "Five comares follow you around." },
  { code: "xp-100", name: "Steam rising", hint: "A hundred xp of cooking notes." },
];

const LEVELS = [0, 40, 100, 200, 350, 600];
const LEVEL_TOPS = [40, 100, 200, 350, 600, 900];

interface ProfilePost {
  id: string;
  title: string;
  photo_url: string | null;
  like_count: number;
}

export default function ProfilePage() {
  const saveData = useSaveData();
  const session = useSession();
  const { profile } = useProfile();
  const router = useRouter();
  const [crew, setCrew] = useState({ following: 0, followers: 0 });
  const [plans, setPlans] = useState<SavedPlan[] | null>(null);
  const [posts, setPosts] = useState<ProfilePost[] | null>(null);
  const [kitchen, setKitchen] = useState<{
    pantry: number;
    recipes: number;
    failed: boolean;
  } | null>(null);
  const [kitchenReload, setKitchenReload] = useState(0);
  const crewTarget = profile?.id;

  useEffect(() => {
    if (!crewTarget) return;
    let alive = true;
    void loadCrewCounts(crewTarget)
      .then((c) => alive && setCrew(c))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [crewTarget]);

  useEffect(() => {
    if (!profile) return;
    let alive = true;
    void loadPlans()
      .then((list) => {
        if (alive) setPlans(list);
      })
      .catch(() => {
        if (alive) setPlans([]);
      });
    return () => {
      alive = false;
    };
  }, [profile]);

  // Real shelf counts, so the profile never looks empty while the pantry,
  // cookbook and grocery lists are full. Each source settles on its own, so
  // one failed read cannot hang the tiles or reject the whole effect.
  useEffect(() => {
    if (!profile) return;
    const sb = db();
    if (!sb) {
      setKitchen({ pantry: 0, recipes: 0, failed: false });
      return;
    }
    let alive = true;
    setKitchen(null);
    const pantryResult = loadPantry()
      .then((items) => ({ count: items.length, ok: true }))
      .catch(() => ({ count: 0, ok: false }));
    const recipeResult = Promise.resolve(
      sb
        .from("personal_recipes")
        .select("id", { count: "exact", head: true })
        .eq("user_id", profile.id),
    )
      .then(({ count, error }) => ({
        count: error ? 0 : count ?? 0,
        ok: !error,
      }))
      .catch(() => ({ count: 0, ok: false }));
    void Promise.all([pantryResult, recipeResult]).then(([pantry, recipes]) => {
      if (!alive) return;
      setKitchen({
        pantry: pantry.count,
        recipes: recipes.count,
        failed: !pantry.ok || !recipes.ok,
      });
    });
    return () => {
      alive = false;
    };
  }, [profile, kitchenReload]);

  // The profile grid: boards this cook put on the community board.
  useEffect(() => {
    if (!profile) return;
    const sb = db();
    if (!sb) {
      setPosts([]);
      return;
    }
    let alive = true;
    void Promise.resolve(
      sb
        .from("shared_plans")
        .select("id, title, photo_url, like_count")
        .eq("user_id", profile.id)
        .is("hidden_at", null)
        .order("created_at", { ascending: false })
        .limit(30),
    )
      .then(({ data }) => {
        if (alive) setPosts((data ?? []) as ProfilePost[]);
      })
      .catch(() => {
        if (alive) setPosts([]);
      });
    return () => {
      alive = false;
    };
  }, [profile]);

  const leave = async () => {
    await signOut();
    router.push("/");
  };

  if (session === undefined) {
    return (
      <>
        <ProfileSkeleton />
        <Footer />
      </>
    );
  }

  if (!profile) {
    return (
      <>
        <Masthead />
        <main id="pp-main" className="mx-auto w-full max-w-xl px-5 py-20 text-center sm:px-7">
          <h1 className="font-display text-3xl font-semibold">Not signed in</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm text-mute">
            Sign in to keep a profile: streaks, badges and a synced kitchen.
          </p>
          <Link
            href="/login"
            className="mt-6 inline-flex min-h-11 items-center rounded-full bg-herb px-6 text-sm font-bold text-paper active:opacity-70"
          >
            Sign in
          </Link>
        </main>
        <Footer />
      </>
    );
  }

  const groceryLists = (plans ?? []).filter((p) => p.plan.shoppingList.length > 0);
  const groceryItems = groceryLists.reduce(
    (acc, p) => acc + p.plan.shoppingList.length,
    0,
  );
  const level = profile.level;
  const floor = LEVELS[level - 1] ?? 0;
  const ceil = LEVEL_TOPS[level - 1] ?? floor + 400;
  const pct = Math.min(100, Math.round(((profile.xp - floor) / (ceil - floor)) * 100));
  const owned = new Set(profile.badges);
  // These badges check the live stats, so old accounts earn them without a fixup run.
  if (profile.plan_count >= 1) owned.add("first-plate");
  if (profile.plan_count >= 5) owned.add("week-runner");
  if (profile.plan_count >= 10) owned.add("home-chef");
  if (profile.streak_days >= 3) owned.add("streak-iii");
  if (profile.streak_days >= 7) owned.add("streak-vii");
  if (profile.share_count >= 1) owned.add("first-share");
  if (crew.followers >= 5) owned.add("crew-v");
  if (profile.xp >= 100) owned.add("xp-100");

  return (
    <>
      <Masthead />
      <main id="pp-main" className="mx-auto w-full max-w-xl pb-2">
        {/* Profile header: photo, three counts, name, bio, one row of actions. */}
        <section className="px-5 pt-3 sm:px-7">
          <BackButton fallbackHref="/" label="Back to the planner" />

          <div className="mt-3 flex items-center gap-5">
            <span className="story-ring shrink-0 rounded-full p-[3px]">
              <Avatar name={profile.display_name} url={profile.avatar_url} size={80} />
            </span>
            <dl className="grid flex-1 grid-cols-3 gap-1 text-center">
              <div>
                <dd className="text-base font-bold">{profile.plan_count}</dd>
                <dt className="text-[11px] text-mute">plans</dt>
              </div>
              <div>
                <dd className="text-base font-bold">{crew.followers}</dd>
                <dt className="text-[11px] text-mute">comares</dt>
              </div>
              <div>
                <dd className="text-base font-bold">{crew.following}</dd>
                <dt className="text-[11px] text-mute">following</dt>
              </div>
            </dl>
          </div>

          <div className="mt-3">
            <h1 className="flex items-center gap-1.5 text-[15px] font-bold">
              <span className="truncate">{profile.display_name}</span>
              {profile.is_private && (
                <span
                  className="flex shrink-0 items-center gap-1 rounded-full bg-paper-deep px-1.5 py-0.5 text-[10px] font-bold text-sun"
                  title="Only your comares sees your boards"
                >
                  <Lock className="size-3" aria-hidden="true" /> private
                </span>
              )}
            </h1>
            <p className="truncate text-xs text-mute">
              {session?.user?.email ?? "Signed in"} · Level {level} · {profile.xp} xp
            </p>
            {profile.bio && <p className="mt-1.5 text-sm leading-snug">{profile.bio}</p>}
          </div>

          <div className="mt-3 flex items-center gap-2">
            <Link
              href="/settings"
              className="flex min-h-9 flex-1 items-center justify-center rounded-lg bg-paper-deep text-sm font-bold transition-colors active:bg-line hover:bg-paper-deep"
            >
              Edit profile
            </Link>
            <Link
              href="/friends"
              aria-label="My comares"
              title="My comares"
              className="flex size-9 items-center justify-center rounded-lg bg-paper-deep transition-colors active:bg-line"
            >
              <Users className="size-4" aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => void leave()}
              aria-label="Sign out"
              title="Sign out"
              className="flex size-9 items-center justify-center rounded-lg bg-paper-deep text-brake transition-colors active:bg-line"
            >
              <LogOut className="size-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4">
            <div
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Progress to the next level"
              className="h-1 overflow-hidden rounded-full bg-paper-deep"
            >
              <div
                className="h-full rounded-full bg-herb transition-all duration-500"
                style={{ width: `${Math.max(4, pct)}%` }}
              />
            </div>
            <div className="mt-1 flex justify-between text-[11px] font-bold text-mute">
              <span>
                {profile.streak_days}-day streak · {profile.share_count} shared
              </span>
              <span>
                Level {level + 1} at {ceil} xp
              </span>
            </div>
          </div>
        </section>

        <WeeklyRecap
          xp={profile.xp}
          streak={profile.streak_days}
          plans={profile.plan_count}
          shared={profile.share_count}
        />

        {/* What is actually in this kitchen, not just the boards. */}
        <section className="mt-2 border-t border-line px-5 py-4 sm:px-7" aria-label="Your kitchen">
          <h2 className="flex items-baseline justify-between text-sm font-bold">
            Your kitchen
            <Link href="/guide" className="text-[11px] font-normal text-mute underline underline-offset-4">
              How it fits together
            </Link>
          </h2>
          <ul className="mt-3 grid grid-cols-3 gap-2">
            {[
              {
                href: "/pantry",
                label: "pantry items",
                value: kitchen?.pantry ?? null,
                Icon: PackageOpen,
                note: "",
              },
              {
                href: "/groceries",
                label: groceryLists.length === 1 ? "grocery list" : "grocery lists",
                value: plans === null ? null : groceryLists.length,
                Icon: ShoppingCart,
                note: groceryItems > 0 ? `${groceryItems} to buy` : "",
              },
              {
                href: "/recipes",
                label: "recipes",
                value: kitchen?.recipes ?? null,
                Icon: NotebookPen,
                note: "",
              },
            ].map(({ href, label, value, Icon, note }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="flex h-full flex-col items-center justify-center gap-0.5 rounded-xl border border-line bg-card px-2 py-3 text-center transition-colors active:bg-paper-deep hover:border-herb"
                >
                  <Icon className="size-4 text-herb" aria-hidden="true" />
                  {value === null ? (
                    <Bar className="my-1 h-6 w-8" />
                  ) : (
                    <span className="font-display text-xl font-semibold">{value}</span>
                  )}
                  <span className="text-[11px] leading-tight text-mute">{label}</span>
                  {note && <span className="text-[10px] font-bold text-sun-deep">{note}</span>}
                </Link>
              </li>
            ))}
          </ul>
          {kitchen?.failed && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-mute">
              <span>Some kitchen counts did not load.</span>
              <button
                type="button"
                onClick={() => setKitchenReload((n) => n + 1)}
                className="inline-flex min-h-8 items-center gap-1 rounded-full bg-paper-deep px-3 font-bold text-herb transition-colors active:opacity-70"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Retry
              </button>
            </div>
          )}
          {kitchen !== null &&
            !kitchen.failed &&
            kitchen.pantry === 0 &&
            kitchen.recipes === 0 && (
              <p className="mt-2 text-xs text-mute">
                The shelves are still empty. Save a plan and its ingredients land in the
                pantry and its dishes in My recipes.
              </p>
            )}
        </section>

        {/* The grid: every board this cook shared, three across like a feed. */}
        <section className="mt-4 border-t border-line">
          <h2 className="flex items-baseline justify-between px-5 pt-3 text-sm font-bold sm:px-7">
            Boards
            {posts !== null && posts.length > 0 && (
              <span className="text-[11px] font-normal text-mute">{posts.length}</span>
            )}
          </h2>
          {posts === null ? (
            <BoardsGridSkeleton />
          ) : posts.length === 0 ? (
            <div className="px-5 py-6 sm:px-7">
              <p className="text-sm text-mute">
                Plans you share land here. Until then your kitchen stays yours.
              </p>
              <Link
                href="/saved"
                className="mt-3 inline-flex min-h-9 items-center rounded-full bg-paper-deep px-4 text-sm font-bold active:bg-line"
              >
                Open my kitchen
              </Link>
            </div>
          ) : (
            <ul className="mt-2 grid grid-cols-3 gap-0.5 bg-line">
              {posts.map((post) => (
                <li key={post.id} className="relative aspect-square bg-card">
                  <Link
                    href={`/community/${post.id}`}
                    aria-label={post.title}
                    className="block size-full active:opacity-70"
                  >
                    {post.photo_url ? (
                      <Image
                        src={post.photo_url}
                        alt={post.title}
                        fill
                        sizes={
                          saveData
                            ? "(max-width: 640px) 20vw, 96px"
                            : "(max-width: 640px) 33vw, 192px"
                        }
                        loading="lazy"
                        className="object-cover"
                      />
                    ) : (
                      <span className="flex size-full flex-col items-center justify-center gap-1 bg-paper-deep px-2 text-center">
                        <CookingPot className="size-5 text-herb" aria-hidden="true" />
                        <span className="line-clamp-2 text-[11px] leading-tight font-bold">
                          {post.title}
                        </span>
                      </span>
                    )}
                  </Link>
                  <span className="pointer-events-none absolute bottom-1 left-1 flex items-center gap-1 rounded bg-ink/60 px-1.5 py-0.5 text-[10px] font-bold text-paper">
                    <Heart className="size-3" aria-hidden="true" />
                    {post.like_count}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Badges as a tile wall, earned ones lit. */}
        <section className="mt-2 border-t border-line px-5 py-4 sm:px-7">
          <h2 className="flex items-baseline justify-between text-sm font-bold">
            Badges
            <span className="text-[11px] font-normal text-mute">
              {owned.size} of {BADGES.length}
            </span>
          </h2>
          <ul className="mt-3 grid grid-cols-3 gap-2">
            {BADGES.map((badge) => {
              const has = owned.has(badge.code);
              return (
                <li
                  key={badge.code}
                  title={badge.hint}
                  className={`flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border p-2 text-center ${
                    has ? "border-line bg-card" : "border-line/60 bg-paper-deep/40 opacity-55"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex size-7 items-center justify-center rounded-full ${
                      has ? "bg-herb text-paper" : "bg-paper-deep text-mute"
                    }`}
                  >
                    {has ? <Check className="size-4" /> : <Lock className="size-3.5" />}
                  </span>
                  <span className="text-[11px] leading-tight font-bold">{badge.name}</span>
                </li>
              );
            })}
          </ul>
        </section>

        <KitchenStats plans={plans} />

        {/* Rows, not cards: every account action is one thumb tall. */}
        <section className="mt-2 border-t border-line" aria-label="Account">
          {[
            { href: "/pantry", label: "Pantry", Icon: PackageOpen },
            { href: "/groceries", label: "Groceries", Icon: ShoppingCart },
            { href: "/recipes", label: "My recipes", Icon: NotebookPen },
            { href: "/settings", label: "Account settings", Icon: Settings },
            { href: "/friends", label: "My comares", Icon: Users },
            { href: "/guide", label: "How to use coci", Icon: BookOpen },
            { href: "/help", label: "Help and feedback", Icon: CircleHelp },
          ].map(({ href, label, Icon }) => (
            <Link
              key={href}
              href={href}
              className="flex min-h-14 items-center gap-3 border-b border-line px-5 transition-colors active:bg-paper-deep sm:px-7"
            >
              <Icon className="size-4 text-mute" aria-hidden="true" />
              <span className="flex-1 text-sm font-bold">{label}</span>
              <ChevronRight className="size-4 text-mute" aria-hidden="true" />
            </Link>
          ))}
          <button
            type="button"
            onClick={() => void leave()}
            className="flex min-h-14 w-full items-center gap-3 px-5 text-brake transition-colors active:bg-paper-deep sm:px-7"
          >
            <LogOut className="size-4" aria-hidden="true" />
            <span className="flex-1 text-left text-sm font-bold">Sign out</span>
          </button>
        </section>
      </main>
      <Footer />
    </>
  );
}
