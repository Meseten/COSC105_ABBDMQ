"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import Masthead from "@/components/Masthead";
import BackButton from "@/components/BackButton";
import Footer from "@/components/Footer";
import Avatar from "@/components/Avatar";
import { getSignedInUserId } from "@/lib/plans";
import {
  acceptFollowRequest,
  declineFollowRequest,
  loadFollowers,
  loadFollowing,
  loadFollowRequests,
  loadSuggestions,
  setFollowing,
  type CookRow,
  type FollowRequestRow,
} from "@/lib/social";
import { useSession } from "@/lib/auth";
import { Lock, UserPlus } from "lucide-react";

type Tab = "discover" | "requests" | "crew" | "followers";

const TABS: { key: Tab; label: string }[] = [
  { key: "discover", label: "Kitchens to peek" },
  { key: "requests", label: "Requests" },
  { key: "crew", label: "My comares" },
  { key: "followers", label: "They follow me" },
];

function CookRowItem({
  cook,
  action,
}: {
  cook: CookRow;
  action: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 px-5 py-3 sm:px-7">
      <Link
        href={`/cooks/${cook.id}`}
        className="shrink-0 rounded-full active:opacity-70"
        title={`Open ${cook.display_name}'s kitchen`}
      >
        <Avatar name={cook.display_name} size={44} />
      </Link>
      <div className="min-w-0 flex-1">
        <Link
          href={`/cooks/${cook.id}`}
          className="block truncate text-sm font-bold active:opacity-70"
        >
          {cook.display_name}
        </Link>
        <p className="truncate text-[11px] text-mute">
          {cook.plan_count} {cook.plan_count === 1 ? "board" : "boards"} ·{" "}
          {cook.is_private ? "private kitchen" : "open kitchen"}
        </p>
      </div>
      {action}
    </li>
  );
}

export default function FriendsPage() {
  const session = useSession();
  const signedIn = session !== undefined && session !== null && !session.user.is_anonymous;
  const [tab, setTab] = useState<Tab>("discover");
  const [userId, setUserId] = useState<string | null>(null);
  const [rows, setRows] = useState<CookRow[] | null>(null);
  const [requests, setRequests] = useState<FollowRequestRow[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    void getSignedInUserId().then(setUserId);
  }, []);

  useEffect(() => {
    if (session === undefined) return;
    if (!signedIn) {
      setRows(null);
      return;
    }
    setRows(null);
    setNextCursor(null);
    let alive = true;
    if (tab === "discover") void loadSuggestions(userId, 24).then((r) => alive && setRows(r));
    else if (!userId) void loadSuggestions(null, 24).then((r) => alive && setRows(r));
    else if (tab === "requests") {
      void loadFollowRequests(userId).then((r) => alive && setRequests(r));
    } else if (tab === "followers") {
      void loadFollowers(userId).then((page) => {
        if (!alive) return;
        setRows(page.rows);
        setNextCursor(page.nextCursor);
      });
    } else {
      void loadFollowing(userId).then((page) => {
        if (!alive) return;
        setRows(page.rows);
        setNextCursor(page.nextCursor);
      });
    }
    return () => {
      alive = false;
    };
  }, [session, tab, userId, signedIn]);

  const follow = async (cook: CookRow) => {
    if (!userId) {
      toast.error("Sign in to build your comares.");
      return;
    }
    try {
      const result = await setFollowing(userId, cook.id, true);
      setRows((prev) => prev?.filter((r) => r.id !== cook.id) ?? prev);
      toast.success(
        result === "requested"
          ? `Request sent to ${cook.display_name}.`
          : `Added ${cook.display_name} to your comares.`,
      );
    } catch {
      toast.error("Could not save that, the kitchen hiccuped.");
    }
  };

  const respond = async (request: FollowRequestRow, accept: boolean) => {
    try {
      if (accept) await acceptFollowRequest(request.requestId);
      else await declineFollowRequest(request.requestId);
      setRequests((prev) => prev?.filter((r) => r.id !== request.id) ?? prev);
      toast.success(accept ? `${request.display_name} is in your comares.` : "Request declined.");
    } catch {
      toast.error("Could not answer that request just now.");
    }
  };

  const loadMore = async () => {
    if (!userId || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page =
        tab === "followers"
          ? await loadFollowers(userId, nextCursor)
          : await loadFollowing(userId, nextCursor);
      setRows((prev) => [...(prev ?? []), ...page.rows]);
      setNextCursor(page.nextCursor);
    } catch {
      toast.error("Could not load more cooks.");
    } finally {
      setLoadingMore(false);
    }
  };

  const removeFollow = async (cook: CookRow) => {
    if (!userId) return;
    try {
      await setFollowing(userId, cook.id, false);
      if (tab === "crew") setRows((prev) => prev?.filter((r) => r.id !== cook.id) ?? prev);
      toast.success(`Unfollowed ${cook.display_name}.`);
    } catch {
      toast.error("Could not save that, the kitchen hiccuped.");
    }
  };

  if (!signedIn) {
    return (
      <>
        <Masthead />
        <main id="pp-main" className="mx-auto w-full max-w-xl px-5 py-20 text-center sm:px-7">
          <h1 className="font-display text-3xl font-semibold">Meet your comares</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm text-mute">
            Follow cooks you like, see their boards first, and pick who gets to see your
            kitchen when it is private.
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

  return (
    <>
      <Masthead />
      <main id="pp-main" className="mx-auto w-full max-w-xl pb-4">
        <div className="px-5 pt-3 sm:px-7">
          <BackButton fallbackHref="/profile" label="Back to your profile" />
        </div>

        <section className="px-5 pt-4 sm:px-7">
          <h1 className="font-display text-[2rem] leading-tight font-semibold">Your comares</h1>
          <p className="mt-0.5 text-sm text-mute">
            The cooks you keep up with, and the kitchens worth a peek.
          </p>
          <div
            className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1"
            role="tablist"
            aria-label="Cook lists"
          >
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={`min-h-9 shrink-0 rounded-full px-3.5 text-sm font-bold transition-colors ${
                  tab === t.key
                    ? "bg-herb text-paper"
                    : "bg-paper-deep text-ink-soft active:opacity-70 hover:text-herb"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </section>

        {tab === "requests" ? (
          requests === null ? (
            <p className="mt-2 border-t border-line px-5 py-8 text-sm text-mute sm:px-7">
              <span className="simmer">Opening the requests...</span>
            </p>
          ) : requests.length === 0 ? (
            <section className="mt-2 border-t border-line px-5 py-8 sm:px-7">
              <p className="text-base font-bold">No one is knocking</p>
              <p className="mt-1 text-sm text-mute">
                Requests land here only when a private kitchen asks to follow yours.
              </p>
              <Link
                href="/community"
                className="mt-4 inline-flex min-h-10 items-center rounded-full bg-herb px-4 text-sm font-bold text-paper active:opacity-70"
              >
                Peek at the community board
              </Link>
            </section>
          ) : (
            <ul className="mt-2 divide-y divide-line border-t border-line">
              {requests.map((request) => (
                <CookRowItem
                  key={request.requestId}
                  cook={request}
                  action={
                    <div className="flex shrink-0 gap-1.5">
                      <button
                        type="button"
                        onClick={() => void respond(request, true)}
                        className="min-h-9 rounded-full bg-herb px-3 text-xs font-bold text-paper active:opacity-70"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => void respond(request, false)}
                        className="min-h-9 rounded-full border border-line px-3 text-xs font-bold text-mute active:bg-paper-deep hover:border-brake hover:text-brake"
                      >
                        Decline
                      </button>
                    </div>
                  }
                />
              ))}
            </ul>
          )
        ) : rows === null ? (
          <p className="mt-2 border-t border-line px-5 py-8 text-sm text-mute sm:px-7">
            <span className="simmer">Knocking on kitchens...</span>
          </p>
        ) : rows.length === 0 ? (
          <section className="mt-2 border-t border-line px-5 py-8 sm:px-7">
            <p className="text-base font-bold">
              {tab === "discover"
                ? "Every kitchen is idle"
                : tab === "crew"
                  ? "No one in your comares yet"
                  : "Quiet week on your board"}
            </p>
            <p className="mt-1 text-sm text-mute">
              {tab === "discover"
                ? "No active cooks right now. When people plan meals, they surface here."
                : tab === "crew"
                  ? "Follow a cook or two. Their boards land on the community feed."
                  : "Nobody follows you yet. Share a plan and the board does the talking."}
            </p>
            {tab === "crew" ? (
              <button
                type="button"
                onClick={() => setTab("discover")}
                className="mt-4 inline-flex min-h-10 items-center rounded-full bg-herb px-4 text-sm font-bold text-paper active:opacity-70"
              >
                Find cooks to follow
              </button>
            ) : (
              <Link
                href={tab === "discover" ? "/community" : "/"}
                className="mt-4 inline-flex min-h-10 items-center rounded-full bg-herb px-4 text-sm font-bold text-paper active:opacity-70"
              >
                {tab === "discover" ? "Browse the community board" : "Plan and share a board"}
              </Link>
            )}
          </section>
        ) : (
          <>
            <ul className="mt-2 divide-y divide-line border-t border-line">
              {rows.map((cook) => (
                <CookRowItem
                  key={cook.id}
                  cook={cook}
                  action={
                    tab === "crew" ? (
                      <button
                        type="button"
                        onClick={() => void removeFollow(cook)}
                        className="min-h-9 shrink-0 rounded-full border border-line px-3.5 text-xs font-bold transition-colors active:bg-paper-deep hover:border-brake hover:text-brake"
                      >
                        Following
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void follow(cook)}
                        aria-label={`Follow ${cook.display_name}`}
                        className="flex min-h-9 shrink-0 items-center gap-1 rounded-full bg-herb px-3.5 text-xs font-bold text-paper transition-opacity active:opacity-70 hover:opacity-90"
                      >
                        <UserPlus className="size-3.5" aria-hidden="true" />
                        Follow
                      </button>
                    )
                  }
                />
              ))}
            </ul>
            {(tab === "crew" || tab === "followers") && nextCursor && (
              <div className="px-5 py-4 sm:px-7">
                <button
                  type="button"
                  onClick={() => void loadMore()}
                  disabled={loadingMore}
                  className="min-h-10 rounded-full border border-line px-4 text-sm font-bold transition-colors active:bg-paper-deep hover:border-herb hover:text-herb disabled:opacity-60"
                >
                  {loadingMore ? "Loading..." : "Load more cooks"}
                </button>
              </div>
            )}
            {tab === "crew" && (
              <p className="flex items-center gap-1.5 px-5 py-4 text-[11px] text-mute sm:px-7">
                <Lock className="size-3" aria-hidden="true" />
                Followers matter only when a kitchen is private, then followers get past the
                curtain.
              </p>
            )}
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
