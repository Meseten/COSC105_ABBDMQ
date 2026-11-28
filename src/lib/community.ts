"use client";

import { db } from "./db";
import { notify } from "./notifications";
import type { MealPlanResult } from "./types";

export interface PublicPlan {
  id: string;
  created_at: string;
  title: string;
  plan: MealPlanResult;
  like_count: number;
  user_id: string;
  cook_name: string | null;
  cook_avatar: string | null;
  visibility: "public" | "buddies";
  photo_url: string | null;
  tags: string[];
  view_count: number;
  liked: boolean;
}

export const BOARD_PAGE_SIZE = 12;
export type BoardSort = "new" | "loved" | "trending";

/**
 * Fetches the public recipe board with my likes marked.
 * sort "new" → newest first; sort "loved" → most-liked first.
 */
export async function loadPublicPlans(
  userId: string | null,
  page = 0,
  sort: BoardSort = "new",
): Promise<PublicPlan[]> {
  const sb = db();
  if (!sb) return [];

  const from = page * BOARD_PAGE_SIZE;
  const { data, error } = await sb
    .from("shared_plans")
    .select("id, created_at, title, plan, like_count, user_id, visibility, photo_url, tags, view_count")
    .order(
      sort === "loved" ? "like_count" : sort === "trending" ? "view_count" : "created_at",
      { ascending: false },
    )
    .order("created_at", { ascending: false })
    .range(from, from + BOARD_PAGE_SIZE - 1);
  if (error || !data) return [];

  const rows = data as Record<string, unknown>[];
  const planIds = rows.map((r) => String(r.id));

  let liked = new Set<string>();
  if (userId && planIds.length) {
    const { data: likes } = await sb
      .from("plan_likes")
      .select("plan_id")
      .eq("user_id", userId)
      .in("plan_id", planIds);
    liked = new Set((likes ?? []).map((l) => String(l.plan_id)));
  }

  let cooks = new Map<string, { name: string; avatar: string | null }>();
  if (rows.length) {
    const { data: cookRows } = await sb
      .from("profiles")
      .select("id, display_name, avatar_url")
      .in("id", [...new Set(rows.map((r) => String(r.user_id)))]);
    cooks = new Map(
      (cookRows ?? []).map((c) => [
        String(c.id),
        {
          name: String(c.display_name ?? ""),
          avatar: c.avatar_url ? String(c.avatar_url) : null,
        },
      ]),
    );
  }

  const unsorted = rows.map((r) => ({
    id: String(r.id),
    created_at: String(r.created_at ?? ""),
    title: String(r.title ?? "A week of meals"),
    plan: r.plan as MealPlanResult,
    like_count: typeof r.like_count === "number" ? r.like_count : 0,
    user_id: String(r.user_id ?? ""),
    cook_name: cooks.get(String(r.user_id ?? ""))?.name ?? null,
    cook_avatar: cooks.get(String(r.user_id ?? ""))?.avatar ?? null,
    visibility: r.visibility === "buddies" ? ("buddies" as const) : ("public" as const),
    photo_url: typeof r.photo_url === "string" && r.photo_url ? r.photo_url : null,
    tags: Array.isArray(r.tags) ? (r.tags as string[]) : [],
    view_count: Number(r.view_count ?? 0),
    liked: liked.has(String(r.id)),
  }));
  return sort === "loved"
    ? unsorted.sort(
        (a, b) => b.like_count - a.like_count || b.created_at.localeCompare(a.created_at),
      )
    : unsorted;
}

export async function loadOnePublicPlan(
  id: string,
  userId: string | null,
): Promise<PublicPlan | null> {
  const sb = db();
  if (!sb) return null;
  const { data, error } = await sb
    .from("shared_plans")
    .select("id, created_at, title, plan, like_count, user_id, visibility, photo_url, tags, view_count")
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as Record<string, unknown>;
  const { data: owner } = await sb
    .from("profiles")
    .select("display_name, avatar_url")
    .eq("id", String(row.user_id))
    .maybeSingle();
  const cook = owner as { display_name?: string | null; avatar_url?: string | null } | null;
  let liked = false;
  if (userId) {
    const { data: mine } = await sb
      .from("plan_likes")
      .select("plan_id")
      .eq("user_id", userId)
      .eq("plan_id", id)
      .maybeSingle();
    liked = Boolean(mine);
  }
  return {
    id: String(row.id),
    created_at: String(row.created_at ?? ""),
    title: String(row.title ?? "A week of meals"),
    plan: row.plan as MealPlanResult,
    like_count: typeof row.like_count === "number" ? row.like_count : 0,
    user_id: String(row.user_id ?? ""),
    cook_name: cook?.display_name ?? null,
    cook_avatar: cook?.avatar_url ? String(cook.avatar_url) : null,
    visibility: row.visibility === "buddies" ? ("buddies" as const) : ("public" as const),
    photo_url: typeof row.photo_url === "string" && row.photo_url ? row.photo_url : null,
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    view_count: Number(row.view_count ?? 0),
    liked,
  };
}

/** Every open is counted once per visit by the caller, never by the browser timer. */
export async function bumpPostView(id: string): Promise<void> {
  const sb = db();
  if (!sb) return;
  await sb.rpc("bump_post_view", { p_post: id });
}

/** Owner edits: title, audience, tags. RLS keeps it to the owner. */
export async function updateSharedPlan(
  id: string,
  patch: {
    title?: string;
    visibility?: "public" | "buddies";
    tags?: string[];
    photo_url?: string | null;
  },
): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const clean = { ...patch };
  if (clean.title !== undefined) clean.title = clean.title.trim().slice(0, 80);
  if (clean.title !== undefined && clean.title.length < 3) {
    throw new Error("Give the post a title of at least 3 characters.");
  }
  if (clean.tags) clean.tags = clean.tags.slice(0, 6);
  const { error } = await sb.from("shared_plans").update(clean).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function toggleLike(
  planId: string,
  userId: string,
  liked: boolean,
): Promise<void> {
  const sb = db();
  if (!sb) return;
  if (liked) {
    await sb.from("plan_likes").delete().eq("plan_id", planId).eq("user_id", userId);
    return;
  }
  await sb.from("plan_likes").insert({ plan_id: planId, user_id: userId });
  // ring the cook's bell, never my own
  const { data: post } = await sb
    .from("shared_plans")
    .select("user_id")
    .eq("id", planId)
    .maybeSingle();
  if (post) {
    void notify({
      targetId: String(post.user_id),
      actorId: userId,
      kind: "like",
      postId: planId,
    });
  }
}

export async function deleteSharedPlan(planId: string, userId: string): Promise<void> {
  const sb = db();
  if (!sb) return;
  await sb.from("shared_plans").delete().eq("id", planId).eq("user_id", userId);
}

/**
 * Posts a plan to the board. The server function creates the row with a
 * fresh like count; audience is switched right after: buddies keeps the
 * board to the people following the cook.
 */
export async function sharePlan(
  plan: MealPlanResult,
  title: string,
  visibility: "public" | "buddies" = "public",
  photoUrl?: string,
  tags: string[] = [],
): Promise<string> {
  const sb = db();
  if (!sb) throw new Error("Sign in first to post recipes.");
  const { data, error } = await sb.rpc("share_plan", {
    p_title: title,
    p_plan: plan as unknown as Record<string, unknown>,
  });
  if (error) throw new Error(error.message);
  const id = String(data);
  const patch: Record<string, unknown> = {};
  if (photoUrl) patch.photo_url = photoUrl;
  if (visibility === "buddies") patch.visibility = "buddies";
  const cleanTags = tags.map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 6);
  if (cleanTags.length) patch.tags = cleanTags;
  if (Object.keys(patch).length) {
    const { error: patchError } = await sb
      .from("shared_plans")
      .update(patch)
      .eq("id", id);
    if (patchError) {
      await sb.from("shared_plans").delete().eq("id", id);
      throw new Error("Could not set who sees this board. Try again.");
    }
  }
  return id;
}

export interface ChatMessageRow {
  id: number;
  user_id: string;
  content: string;
  created_at: string;
}

export async function loadChatHistory(): Promise<ChatMessageRow[]> {
  const sb = db();
  if (!sb) return [];
  const { data, error } = await sb
    .from("chat_messages")
    .select("id, user_id, content, created_at")
    .order("created_at", { ascending: false })
    .limit(60);
  if (error || !data) return [];
  return (data as ChatMessageRow[]).reverse();
}

export async function sendChatMessage(
  content: string,
  userId: string,
): Promise<ChatMessageRow | null> {
  const sb = db();
  if (!sb) return null;
  const { data, error } = await sb
    .from("chat_messages")
    .insert({ content, user_id: userId })
    .select("id, user_id, content, created_at")
    .single();
  if (error || !data) return null;
  return data as ChatMessageRow;
}

/** Requests the plan-level xp bump and returns the refreshed profile row. */
export async function grantPlanXp(): Promise<Record<string, unknown> | null> {
  const sb = db();
  if (!sb || !(await sb.auth.getUser()).data?.user) return null;
  const { data, error } = await sb.rpc("grant_plan_xp");
  if (error || !data) return null;
  const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null;
  return row ?? null;
}
