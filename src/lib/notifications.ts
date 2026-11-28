"use client";

import { db } from "./db";

export type NotificationKind = "follow" | "like" | "comment" | "save";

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

/** Tell someone something happened. The cook is never notified of their own moves. */
export async function notify(opts: {
  targetId: string;
  actorId: string;
  kind: NotificationKind;
  postId?: string | null;
}): Promise<void> {
  if (!opts.targetId || opts.actorId === opts.targetId) return;
  const sb = db();
  if (!sb) return;
  // respect the target cook's bell settings, silence wins
  const FLAGS: Record<NotificationKind, string> = {
    follow: "notif_follows",
    like: "notif_likes",
    comment: "notif_comments",
    save: "notif_saves",
  };
  const flag = FLAGS[opts.kind];
  const { data: prefs } = await sb
    .from("profiles")
    .select(flag)
    .eq("id", opts.targetId)
    .maybeSingle();
  const prefVal = prefs
    ? (prefs as unknown as Record<string, unknown>)[flag]
    : true;
  if (prefVal === false) return;
  await sb
    .from("notifications")
    .insert({
      user_id: opts.targetId,
      actor_id: opts.actorId,
      kind: opts.kind,
      post_id: opts.postId ?? null,
    })
    .then(() => undefined);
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

/** Latest pings with cook names and post titles attached. */
export async function loadInbox(userId: string, limit = 20): Promise<NotificationRow[]> {
  const sb = db();
  if (!sb) return [];
  const { data } = await sb
    .from("notifications")
    .select("id, kind, is_read, created_at, actor_id, post_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (!data) return [];
  const actorIds = [...new Set(data.map((r) => String(r.actor_id)))];
  const postIds = [...new Set(data.filter((r) => r.post_id).map((r) => String(r.post_id)))];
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
  return data.map((r) => ({
    id: String(r.id),
    kind: String(r.kind) as NotificationKind,
    is_read: Boolean(r.is_read),
    created_at: String(r.created_at),
    actor_id: String(r.actor_id),
    actor_name: names.get(String(r.actor_id)) ?? null,
    post_id: r.post_id ? String(r.post_id) : null,
    post_title: r.post_id ? (titles.get(String(r.post_id)) ?? null) : null,
  }));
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
