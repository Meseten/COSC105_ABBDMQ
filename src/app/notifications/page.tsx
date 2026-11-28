"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { Bell, Bookmark, Heart, MessageCircle, UserRoundPlus } from "lucide-react";
import Masthead from "@/components/Masthead";
import Footer from "@/components/Footer";
import { useSession } from "@/lib/auth";
import {
  loadInbox,
  markAllRead,
  markRead,
  type NotificationRow,
} from "@/lib/notifications";
import { getSignedInUserId } from "@/lib/plans";

const COPY: Record<NotificationRow["kind"], string> = {
  follow: "followed you",
  like: "tasted your board",
  comment: "left a chika on your board",
  save: "saved your board to try",
};

function icon(kind: NotificationRow["kind"]) {
  if (kind === "follow") return <UserRoundPlus className="size-4" aria-hidden="true" />;
  if (kind === "like") return <Heart className="size-4" aria-hidden="true" />;
  if (kind === "comment") return <MessageCircle className="size-4" aria-hidden="true" />;
  return <Bookmark className="size-4" aria-hidden="true" />;
}

export default function NotificationsPage() {
  const session = useSession();
  const signedIn = session !== undefined && session !== null && !session.user.is_anonymous;
  const [userId, setUserId] = useState<string | null>(null);
  const [rows, setRows] = useState<NotificationRow[] | null>(null);
  const [filter, setFilter] = useState<"all" | "unread">("all");

  useEffect(() => {
    void getSignedInUserId().then(setUserId);
  }, []);

  const refresh = useCallback(async () => {
    if (!userId) {
      setRows([]);
      return;
    }
    setRows(await loadInbox(userId, 60));
  }, [userId]);

  useEffect(() => {
    if (session === undefined) return;
    void refresh();
  }, [session, refresh]);

  const read = async (row: NotificationRow) => {
    if (row.is_read) return;
    setRows((cur) => cur?.map((r) => (r.id === row.id ? { ...r, is_read: true } : r)) ?? null);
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

  const unread = rows?.filter((r) => !r.is_read).length ?? 0;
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
                ["unread", `Unread${unread ? ` ${unread}` : ""}`],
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
          {unread > 0 && (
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
          <p className="py-6 text-sm text-mute">
            <span className="simmer">Listening for pings...</span>
          </p>
        ) : shown.length === 0 ? (
          <div className="index-card p-6">
            <p className="font-display text-xl font-semibold">
              {filter === "unread" ? "Nothing unread" : "Quiet so far"}
            </p>
            <p className="mt-2 text-sm text-mute">
              Post a board or follow a cook, and the answers land here.
            </p>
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
      </main>
      <Footer />
    </>
  );
}
