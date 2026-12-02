"use client";

import { db } from "./db";
import { loadBlockedIds } from "./blocks";
import { removePhoto } from "./photos";

export type CommentRow = {
  id: string;
  post_id: string;
  user_id: string;
  body: string;
  created_at: string;
  parent_comment_id: string | null;
  like_count: number;
  cook_name: string | null;
  cook_avatar_url: string | null;
  photo_url: string | null;
};

export type CommentsPage = {
  rows: CommentRow[];
  nextCursor: string | null;
};

function encodeCursor(createdAt: string, id: string): string {
  return btoa(encodeURIComponent(`${createdAt}|${id}`));
}

function decodeCursor(cursor: string): { createdAt: string; id: string } | null {
  try {
    const [createdAt, id] = decodeURIComponent(atob(cursor)).split("|");
    return createdAt && id ? { createdAt, id } : null;
  } catch {
    return null;
  }
}

/**
 * One page of chika, newest first, with the cook name attached. Pass the
 * returned cursor to load the older page before it.
 */
export async function loadComments(
  postId: string,
  before?: string | null,
  limit = 20,
  viewerId: string | null = null,
): Promise<CommentsPage> {
  const sb = db();
  if (!sb) return { rows: [], nextCursor: null };
  let query = sb
    .from("post_comments")
    .select("id, post_id, user_id, body, created_at, parent_comment_id, photo_url, like_count, profiles!post_comments_user_id_fkey(display_name, avatar_url)")
    .eq("post_id", postId);
  const cursor = before ? decodeCursor(before) : null;
  if (cursor) {
    query = query.or(
      `created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${cursor.id})`,
    );
  }
  const { data } = await query
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);
  if (!data) return { rows: [], nextCursor: null };
  const blocked = await loadBlockedIds(viewerId);
  const hasMore = data.length > limit;
  const rawPage = hasMore ? data.slice(0, limit) : data;
  const oldest = rawPage[rawPage.length - 1];
  const page = rawPage
    .filter((row) => !blocked.has(String(row.user_id)))
    .map((r) => {
      const row = r as unknown as {
        profiles:
          | { display_name: string | null; avatar_url: string | null }
          | { display_name: string | null; avatar_url: string | null }[]
          | null;
      };
      const p = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
      return {
        id: String(r.id),
        post_id: String(r.post_id),
        user_id: String(r.user_id),
        body: String(r.body),
        created_at: String(r.created_at),
        parent_comment_id: r.parent_comment_id ? String(r.parent_comment_id) : null,
        like_count: Number(r.like_count ?? 0),
        cook_name: p?.display_name ?? null,
        cook_avatar_url: p?.avatar_url ? String(p.avatar_url) : null,
        photo_url: typeof r.photo_url === "string" && r.photo_url ? r.photo_url : null,
      };
    });
  return {
    rows: page.reverse(),
    nextCursor:
      hasMore && oldest
        ? encodeCursor(String(oldest.created_at), String(oldest.id))
        : null,
  };
}

/** Post a chika, or a reply to one. The database rejects empty and too-long text. */
export async function addComment(
  postId: string,
  userId: string,
  body: string,
  parentId?: string | null,
  photoUrl?: string,
): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const clean = body.trim().slice(0, 500);
  if (!clean && !photoUrl) throw new Error("Nothing to say yet, or snap a photo.");
  const { error } = await sb.from("post_comments").insert({
    post_id: postId,
    user_id: userId,
    body: clean,
    parent_comment_id: parentId ?? null,
    photo_url: photoUrl ?? null,
  });
  if (error) throw new Error(error.message);
  // The post_comments trigger writes owner, reply and @mention bells.
}

/** Which chikas on this board the cook already hearted. */
export async function loadCommentLikes(
  postId: string,
  userId: string | null,
): Promise<Set<string>> {
  if (!userId) return new Set();
  const sb = db();
  if (!sb) return new Set();
  const { data: comments } = await sb.from("post_comments").select("id").eq("post_id", postId);
  const ids = (comments ?? []).map((c) => String(c.id));
  if (ids.length === 0) return new Set();
  const { data } = await sb
    .from("comment_likes")
    .select("comment_id")
    .eq("user_id", userId)
    .in("comment_id", ids);
  return new Set((data ?? []).map((r) => String(r.comment_id)));
}

/** Heart a chika, or take the heart back. The trigger owns the count. */
export async function toggleCommentLike(
  commentId: string,
  userId: string,
  liked: boolean,
): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  if (liked) {
    const { error } = await sb
      .from("comment_likes")
      .delete()
      .eq("comment_id", commentId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return;
  }
  const { error } = await sb
    .from("comment_likes")
    .insert({ comment_id: commentId, user_id: userId });
  if (error) throw new Error(error.message);
}

/** Fix the wording of one of my own chikas. */
export async function updateComment(id: string, body: string): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const clean = body.trim().slice(0, 500);
  if (!clean) throw new Error("Nothing to say yet.");
  const { error } = await sb.from("post_comments").update({ body: clean }).eq("id", id);
  if (error) throw new Error(error.message);
}

/** Remove one comment and the photo it carried. The cook who wrote it, the
 * board owner, or a moderator can do this. */
export async function deleteComment(id: string): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const { data } = await sb
    .from("post_comments")
    .select("photo_url")
    .eq("id", id)
    .maybeSingle();
  const photo = data?.photo_url ? String(data.photo_url) : null;
  const { error } = await sb.from("post_comments").delete().eq("id", id);
  if (error) throw new Error(error.message);
  if (photo) await removePhoto(photo);
}
