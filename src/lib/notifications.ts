"use client";

import { db } from "./db";

export type NotificationKind =
  | "follow"
  | "follow_request"
  | "follow_accept"
  | "like"
  | "comment"
  | "save"
  | "board_invite";

export type NotificationRow = {
  id: string;
  kind: NotificationKind;
  is_read: boolean;
  created_at: string;
  actor_id: string;
  actor_name: string | null;
  post_id: string | null;
  post_title: string | null;
};

export type InboxPage = {
  rows: NotificationRow[];
  nextCursor: string | null;
};

type InboxCursor = { createdAt: string; id: string };

function encodeCursor(cursor: InboxCursor): string {
  return btoa(JSON.stringify(cursor));
}

function decodeCursor(cursor: string): InboxCursor | null {
  try {
    const parsed = JSON.parse(atob(cursor)) as Partial<InboxCursor>;
    return typeof parsed.createdAt === "string" && typeof parsed.id === "string"
      ? { createdAt: parsed.createdAt, id: parsed.id }
      : null;
  } catch {
    return null;
  }
}

/**
 * Bells are written by Postgres triggers on likes, comments, follows and saves.
 * The browser never inserts a notification row, so a forged bell cannot be
 * created from the client.
 */

/** Live bell: subscribe to this cook's inserts and read-state updates. */
export function subscribeToNotifications(
  userId: string,
  onChange: () => void,
): () => void {
  const sb = db();
  if (!sb) return () => {};
  // Each live surface gets its own channel: two components sharing one name
  // would try to add callbacks to the already-subscribed channel.
  const channel = sb
    .channel(`coci-notifications-${userId}-${crypto.randomUUID()}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "notifications",
        filter: `user_id=eq.${userId}`,
      },
      onChange,
    )
    .subscribe();
  return () => {
    void sb.removeChannel(channel);
  };
}

/** Bell badge: how many pings are still unread. */
export async function unreadCount(userId: string | null): Promise<number> {
  if (!userId) return 0;
  const sb = db();
  if (!sb) return 0;
  const { count } = await sb
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("is_read", false);
  return count ?? 0;
}

/**
 * One inbox page, newest first, with cook names and post titles attached.
 * Pass the returned cursor to fetch the page before it.
 */
export async function loadInbox(
  userId: string,
  limit = 20,
  before: string | null = null,
): Promise<InboxPage> {
  const sb = db();
  if (!sb) return { rows: [], nextCursor: null };
  let query = sb
    .from("notifications")
    .select("id, kind, is_read, created_at, actor_id, post_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);
  const cursor = before ? decodeCursor(before) : null;
  if (cursor) {
    query = query.or(
      `created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`,
    );
  }
  const { data } = await query;
  if (!data) return { rows: [], nextCursor: null };
  const hasMore = data.length > limit;
  const page = hasMore ? data.slice(0, limit) : data;
  const oldest = page[page.length - 1];
  const nextCursor =
    hasMore && oldest
      ? encodeCursor({ createdAt: String(oldest.created_at), id: String(oldest.id) })
      : null;
  const actorIds = [...new Set(page.map((r) => String(r.actor_id)))];
  const postIds = [...new Set(page.filter((r) => r.post_id).map((r) => String(r.post_id)))];
  // Separate reads keep the inbox working even when PostgREST has just seen a
  // schema change and its embedded-relationship cache is stale.
  const [people, posts] = await Promise.all([
    actorIds.length
      ? sb.from("profiles").select("id, display_name").in("id", actorIds)
      : Promise.resolve({ data: [] as { id: string; display_name: string | null }[] }),
    postIds.length
      ? sb.from("shared_plans").select("id, title").in("id", postIds)
      : Promise.resolve({ data: [] as { id: string; title: string | null }[] }),
  ]);
  const names = new Map((people.data ?? []).map((p) => [String(p.id), p.display_name ?? null]));
  const titles = new Map((posts.data ?? []).map((p) => [String(p.id), p.title ?? null]));
  return {
    rows: page.map((r) => ({
      id: String(r.id),
      kind: String(r.kind) as NotificationKind,
      is_read: Boolean(r.is_read),
      created_at: String(r.created_at),
      actor_id: String(r.actor_id),
      actor_name: names.get(String(r.actor_id)) ?? null,
      post_id: r.post_id ? String(r.post_id) : null,
      post_title: r.post_id ? (titles.get(String(r.post_id)) ?? null) : null,
    })),
    nextCursor,
  };
}

/** Clear the badge after reading. */
export async function markAllRead(userId: string): Promise<void> {
  const sb = db();
  if (!sb) return;
  await sb.from("notifications").update({ is_read: true }).eq("user_id", userId).eq("is_read", false);
}

/** Marks one ping, used by the inbox page. */
export async function markRead(id: string): Promise<void> {
  const sb = db();
  if (!sb) return;
  await sb.from("notifications").update({ is_read: true }).eq("id", id);
}
