"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { Bell, Bookmark, Heart, MessageCircle, UserRoundPlus } from "lucide-react";
import Masthead from "@/components/Masthead";
import { ListRowsSkeleton } from "@/components/PageSkeletons";
import Footer from "@/components/Footer";
import { useSession } from "@/lib/auth";
import {
  loadInbox,
  markAllRead,
  markRead,
  subscribeToNotifications,
  unreadCount,
  type NotificationRow,
} from "@/lib/notifications";
import { getSignedInUserId } from "@/lib/plans";

const COPY: Record<NotificationRow["kind"], string> = {
  follow: "followed you",
  follow_request: "asked to follow your kitchen",
  follow_accept: "accepted your follow request",
  like: "tasted your board",
  comment: "left a chika on your board",
  save: "saved your board to try",
  board_invite: "seated you at their group board",
};

function icon(kind: NotificationRow["kind"]) {
  if (
    kind === "follow" ||
    kind === "follow_request" ||
    kind === "follow_accept" ||
    kind === "board_invite"
  ) {
    return <UserRoundPlus className="size-4" aria-hidden="true" />;
  }
  if (kind === "like") return <Heart className="size-4" aria-hidden="true" />;
  if (kind === "comment") return <MessageCircle className="size-4" aria-hidden="true" />;
  return <Bookmark className="size-4" aria-hidden="true" />;
}

export default function NotificationsPage() {
  const session = useSession();
  const signedIn = session !== undefined && session !== null && !session.user.is_anonymous;
  const [userId, setUserId] = useState<string | null>(null);
  const [rows, setRows] = useState<NotificationRow[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [filter, setFilter] = useState<"all" | "unread">("all");

  useEffect(() => {
    void getSignedInUserId().then(setUserId);
  }, []);

  const refresh = useCallback(async () => {
    if (!userId) {
      setRows([]);
      setCursor(null);
      setHasMore(false);
      setUnreadTotal(0);
      return;
    }
    const [page, total] = await Promise.all([loadInbox(userId, 60), unreadCount(userId)]);
    setRows(page.rows);
    setCursor(page.nextCursor);
    setHasMore(Boolean(page.nextCursor));
    setUnreadTotal(total);
  }, [userId]);

  useEffect(() => {
    if (session === undefined) return;
    void refresh();
  }, [session, refresh]);

  useEffect(() => {
    if (!userId) return;
    return subscribeToNotifications(userId, () => {
      void refresh();
    });
  }, [userId, refresh]);

  const loadOlder = async () => {
    if (!userId || !cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await loadInbox(userId, 60, cursor);
      setRows((current) => {
        const seen = new Set((current ?? []).map((row) => row.id));
        return [...(current ?? []), ...page.rows.filter((row) => !seen.has(row.id))];
      });
      setCursor(page.nextCursor);
      setHasMore(Boolean(page.nextCursor));
    } catch {
      toast.error("Could not load older pings.");
    } finally {
      setLoadingMore(false);
    }
  };

  const read = async (row: NotificationRow) => {
    if (row.is_read) return;
    setRows((cur) => cur?.map((r) => (r.id === row.id ? { ...r, is_read: true } : r)) ?? null);
    setUnreadTotal((count) => Math.max(0, count - 1));
    try {
      await markRead(row.id);
    } catch {
      toast.error("Could not mark that read.");
    }
  };

  const clearAll = async () => {
    if (!userId) return;
    try {
      await markAllRead(userId);
      setRows((cur) => cur?.map((r) => ({ ...r, is_read: true })) ?? null);
      setUnreadTotal(0);
      toast.success("Bell cleared.");
    } catch {
      toast.error("Could not clear the bell.");
    }
  };

  if (session !== undefined && !signedIn) {
    return (
      <>
        <Masthead />
        <main id="pp-main" className="mx-auto max-w-xl px-5 py-16 text-center">
          <Bell className="mx-auto size-10 text-mute" aria-hidden="true" />
          <h1 className="mt-3 font-display text-3xl font-semibold">Your bell needs an account</h1>
          <p className="mt-2 text-sm text-mute">
            Sign in to keep follows, hearts, chikas and saves in one place.
          </p>
          <Link
            href="/login"
            className="mt-6 inline-block rounded-sm bg-herb px-5 py-3 text-sm font-bold text-paper"
          >
            Sign in
          </Link>
        </main>
        <Footer />
      </>
    );
  }

  const shown = (rows ?? []).filter((r) => (filter === "unread" ? !r.is_read : true));

  return (
    <>
      <Masthead />
      <main id="pp-main" className="mx-auto max-w-2xl px-5 pb-16 sm:px-8">
        <section className="py-8">
          <h1 className="font-display text-3xl font-semibold">Your bell</h1>
          <p className="mt-1 text-sm text-mute">
            Every follow, heart, chika and shelf from your comares. Reading one clears it.
          </p>
        </section>

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div
            className="flex overflow-hidden rounded-sm border border-line"
            role="group"
            aria-label="Filter notifications"
          >
            {(
              [
                ["all", "Everything"],
                ["unread", `Unread${unreadTotal ? ` ${unreadTotal}` : ""}`],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
                className={`min-h-10 px-4 text-sm font-bold transition-colors ${
                  filter === value ? "bg-herb text-paper" : "bg-card text-mute hover:text-herb"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {unreadTotal > 0 && (
            <button
              type="button"
              onClick={() => void clearAll()}
              className="min-h-10 rounded-sm border border-line px-4 text-sm font-bold transition-colors hover:border-herb hover:text-herb"
            >
              Mark all read
            </button>
          )}
        </div>

        {rows === null || session === undefined ? (
          <div className="py-2">
            <ListRowsSkeleton rows={5} />
          </div>
        ) : shown.length === 0 && !hasMore ? (
          <div className="index-card p-6">
            <p className="font-display text-xl font-semibold">
              {filter === "unread" ? "Nothing unread" : "Quiet so far"}
            </p>
            <p className="mt-2 text-sm text-mute">
              Post a board or follow a cook, and the answers land here.
            </p>
            {filter === "unread" ? (
              <button
                type="button"
                onClick={() => setFilter("all")}
                className="mt-4 inline-flex min-h-10 items-center rounded-full bg-herb px-4 text-sm font-bold text-paper active:opacity-70"
              >
                See all notifications
              </button>
            ) : (
              <Link
                href="/community"
                className="mt-4 inline-flex min-h-10 items-center rounded-full bg-herb px-4 text-sm font-bold text-paper active:opacity-70"
              >
                Find a board to follow
              </Link>
            )}
          </div>
        ) : (
          <>
            {shown.length === 0 ? (
              <div className="index-card p-6">
                <p className="font-display text-xl font-semibold">No unread on this page</p>
                <p className="mt-2 text-sm text-mute">Older pings may still be waiting.</p>
              </div>
            ) : (
              <ul className="index-card divide-y divide-line">
                {shown.map((n) => (
              <li key={n.id}>
                <Link
                  href={n.post_id ? `/community/${n.post_id}` : `/cooks/${n.actor_id}`}
                  onClick={() => void read(n)}
                  className={`flex items-start gap-3 px-4 py-3 transition-colors hover:bg-paper-deep ${
                    n.is_read ? "text-mute" : ""
                  }`}
                >
                  <span className={`mt-0.5 shrink-0 ${n.is_read ? "text-mute" : "text-sun-deep"}`}>
                    {icon(n.kind)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={n.is_read ? "" : "font-bold"}>
                      {n.actor_name ?? "A cook"} {COPY[n.kind]}
                    </span>
                    {n.post_title && (
                      <span className="block truncate text-xs text-mute">{n.post_title}</span>
                    )}
                    <span className="block text-[11px] text-mute">
                      {new Intl.DateTimeFormat("en-PH", {
                        month: "short",
                        day: "numeric",
                        hour: "numeric",
                        minute: "2-digit",
                      }).format(new Date(n.created_at))}
                    </span>
                  </span>
                  {!n.is_read && (
                    <span
                      aria-label="Unread"
                      className="mt-2 size-2 shrink-0 rounded-full bg-brake"
                    />
                  )}
                </Link>
              </li>
                ))}
              </ul>
            )}
            {hasMore && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={() => void loadOlder()}
                  disabled={loadingMore}
                  className="min-h-11 rounded-full border border-line px-5 text-sm font-bold transition-colors hover:border-herb hover:text-herb disabled:opacity-60"
                >
                  {loadingMore ? "Opening older pings..." : "Load older pings"}
                </button>
              </div>
            )}
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
