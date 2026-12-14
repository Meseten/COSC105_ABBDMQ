"use client";

import { db } from "./db";
import { loadBlockedIds } from "./blocks";
import type { PublicPlan } from "./community";

export type SavedBoardsPage = {
  rows: PublicPlan[];
  nextCursor: string | null;
};

export const SAVED_BOARDS_PAGE_SIZE = 12;

function encodeCursor(createdAt: string, postId: string): string {
  return btoa(encodeURIComponent(`${createdAt}|${postId}`));
}

function decodeCursor(cursor: string): { createdAt: string; postId: string } | null {
  try {
    const [createdAt, postId] = decodeURIComponent(atob(cursor)).split("|");
    return createdAt && postId ? { createdAt, postId } : null;
  } catch {
    return null;
  }
}
import type { MealPlanResult } from "./types";

/** Bookmark another cook's board so it lands in your "want to try" shelf. */
export async function saveBoard(post: PublicPlan, userId: string): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const { error } = await sb.from("board_saves").insert({ user_id: userId, post_id: post.id });
  if (error) {
    if (error.code === "23505") return; // already saved is fine, and must not ring again
    throw new Error(error.message);
  }
  // The board_saves trigger owns the bell; unsaving removes it.
}

export async function unsaveBoard(postId: string, userId: string): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const { error } = await sb
    .from("board_saves")
    .delete()
    .eq("user_id", userId)
    .eq("post_id", postId);
  if (error) throw new Error(error.message);
}

/** Which of these posts are on my shelf. */
export async function savedPostIds(postIds: string[], userId: string | null): Promise<Set<string>> {
  if (!userId || postIds.length === 0) return new Set();
  const sb = db();
  if (!sb) return new Set();
  const { data } = await sb
    .from("board_saves")
    .select("post_id")
    .eq("user_id", userId)
    .in("post_id", postIds);
  return new Set((data ?? []).map((r) => String(r.post_id)));
}

/** Full shelf: saved posts of other cooks, newest first, one cursor page at a time. */
export async function loadSavedBoards(
  userId: string,
  before?: string | null,
  limit = SAVED_BOARDS_PAGE_SIZE,
): Promise<SavedBoardsPage> {
  const sb = db();
  if (!sb) return { rows: [], nextCursor: null };
  let query = sb
    .from("board_saves")
    .select("post_id, created_at")
    .eq("user_id", userId);
  const cursor = before ? decodeCursor(before) : null;
  if (cursor) {
    query = query.or(
      `created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},post_id.lt.${cursor.postId})`,
    );
  }
  const { data, error } = await query
    .order("created_at", { ascending: false })
    .order("post_id", { ascending: false })
    .limit(limit + 1);
  if (error || !data || data.length === 0) return { rows: [], nextCursor: null };
  const hasMore = data.length > limit;
  const saves = data.slice(0, limit);
  const ids = saves.map((r) => String(r.post_id));
  const last = saves[saves.length - 1];
  const nextCursor =
    hasMore && last ? encodeCursor(String(last.created_at), String(last.post_id)) : null;

  const { data: posts } = await sb
    .from("shared_plans")
    .select("id, user_id, title, plan, like_count, created_at, visibility, photo_url, tags, view_count, version")
    .in("id", ids)
    .in("visibility", ["public", "buddies"])
    .is("hidden_at", null);
  if (!posts) return { rows: [], nextCursor };
  const blocked = await loadBlockedIds(userId);
  const order = new Map(ids.map((id, i) => [id, i]));
  const { loadAllFollowing } = await import("./social");
  const following = new Set((await loadAllFollowing(userId)).map((c) => c.id));
  // Keep only posts the shelf owner can actually root for: public and crew.
  const out = posts
    .filter(
      (p) =>
        !blocked.has(String(p.user_id)) &&
        (p.visibility === "public" || following.has(String(p.user_id))),
    )
    .sort((a, b) => (order.get(String(a.id)) ?? 0) - (order.get(String(b.id)) ?? 0));
  const visibleIds = out.map((p) => String(p.id));
  const [cooksResult, likesResult] = await Promise.all([
    (async () => {
      const ownerIds = [...new Set(out.map((p) => String(p.user_id)))];
      if (ownerIds.length === 0) return { data: [] as Record<string, unknown>[] };
      return sb.from("profiles").select("id, display_name, avatar_url").in("id", ownerIds);
    })(),
    visibleIds.length
      ? sb
          .from("plan_likes")
          .select("plan_id")
          .eq("user_id", userId)
          .in("plan_id", visibleIds)
      : Promise.resolve({ data: [] as { plan_id: string }[] }),
  ]);
  const cooks = new Map(
    (cooksResult.data ?? []).map((c) => [
      String(c.id),
      {
        name: String(c.display_name ?? ""),
        avatar: c.avatar_url ? String(c.avatar_url) : null,
      },
    ]),
  );
  const liked = new Set((likesResult.data ?? []).map((l) => String(l.plan_id)));
  return {
    rows: out.map((p) => ({
      id: String(p.id),
      user_id: String(p.user_id),
      title: String(p.title),
      plan: p.plan as MealPlanResult,
      like_count: Number(p.like_count ?? 0),
      created_at: String(p.created_at),
      visibility: p.visibility === "buddies" ? ("buddies" as const) : ("public" as const),
      photo_url: typeof p.photo_url === "string" && p.photo_url ? p.photo_url : null,
      tags: Array.isArray(p.tags) ? (p.tags as string[]) : [],
      view_count: Number(p.view_count ?? 0),
      version: Number(p.version ?? 1),
      liked: liked.has(String(p.id)),
      cook_name: cooks.get(String(p.user_id))?.name ?? null,
      cook_avatar: cooks.get(String(p.user_id))?.avatar ?? null,
    })),
    nextCursor,
  };
}
