"use client";

import { db } from "./db";
import { loadBlockedIds } from "./blocks";

export interface CookRow {
  id: string;
  display_name: string;
  xp: number;
  plan_count: number;
  streak_days: number;
  is_private: boolean;
}

export type FollowPage = {
  rows: CookRow[];
  nextCursor: string | null;
};

export type FollowResult = "following" | "requested" | "none";
export type FollowState = "following" | "requested" | "none";

export type FollowRequestRow = CookRow & {
  requestId: string;
  requestedAt: string;
};

/** True when the signed-in cook follows the given account. */
export async function isFollowing(
  followerId: string | null,
  followingId: string,
): Promise<boolean> {
  if (!followerId) return false;
  const sb = db();
  if (!sb) return false;
  const { data } = await sb
    .from("follows")
    .select("follower_id")
    .eq("follower_id", followerId)
    .eq("following_id", followingId)
    .maybeSingle();
  return Boolean(data);
}

/** Whether the viewer follows, has a pending request, or has neither. */
export async function getFollowState(
  followerId: string | null,
  followingId: string,
): Promise<FollowState> {
  if (!followerId) return "none";
  const sb = db();
  if (!sb) return "none";
  const { data: follow } = await sb
    .from("follows")
    .select("follower_id")
    .eq("follower_id", followerId)
    .eq("following_id", followingId)
    .maybeSingle();
  if (follow) return "following";
  const { data: request } = await sb
    .from("follow_requests")
    .select("id")
    .eq("requester", followerId)
    .eq("target", followingId)
    .eq("status", "pending")
    .maybeSingle();
  return request ? "requested" : "none";
}

/**
 * Follows a cook. A private kitchen receives a pending request instead of a
 * follows row; the database has the same guard for direct client writes.
 */
export async function setFollowing(
  followerId: string,
  followingId: string,
  following: boolean,
): Promise<FollowResult> {
  const sb = db();
  if (!sb) throw new Error("Storage is not configured for this build.");

  if (!following) {
    await sb
      .from("follows")
      .delete()
      .eq("follower_id", followerId)
      .eq("following_id", followingId);
    await sb
      .from("follow_requests")
      .delete()
      .eq("requester", followerId)
      .eq("target", followingId)
      .eq("status", "pending");
    return "none";
  }

  const { data: target, error: profileError } = await sb
    .from("profiles")
    .select("is_private")
    .eq("id", followingId)
    .maybeSingle();
  if (profileError) throw new Error(profileError.message);

  if (target?.is_private) {
    const { data: existing } = await sb
      .from("follow_requests")
      .select("id, status")
      .eq("requester", followerId)
      .eq("target", followingId)
      .maybeSingle();
    if (existing?.status === "pending") return "requested";
    if (existing) {
      await sb.from("follow_requests").delete().eq("id", existing.id);
    }
    const { error } = await sb.from("follow_requests").insert({
      requester: followerId,
      target: followingId,
      status: "pending",
    });
    if (error) throw new Error(error.message);
    // The follow_requests trigger writes the request bell.
    return "requested";
  }

  await sb
    .from("follows")
    .insert({ follower_id: followerId, following_id: followingId });
  // The follows trigger writes the bell and removes it on unfollow.
  return "following";
}

function toCook(profile: unknown): CookRow | null {
  if (!profile || typeof profile !== "object" || !("id" in profile)) return null;
  const p = profile as CookRow;
  return {
    ...p,
    xp: Number(p.xp) || 0,
    plan_count: Number(p.plan_count) || 0,
    streak_days: Number(p.streak_days) || 0,
  };
}

function parsePage(
  data: Record<string, unknown>[] | null,
  limit: number,
): FollowPage {
  const rows = (data ?? []).slice(0, limit);
  const shaped = rows
    .map((r) => ({
      cook: toCook(r.profiles),
      createdAt: String(r.created_at ?? ""),
    }))
    .filter((r): r is { cook: CookRow; createdAt: string } => Boolean(r.cook));
  const hasMore = (data?.length ?? 0) > limit;
  return {
    rows: shaped.map((r) => r.cook),
    nextCursor: hasMore ? shaped[shaped.length - 1]?.createdAt ?? null : null,
  };
}

/** Everyone the given cook follows, one cursor page at a time. */
export async function loadFollowing(
  cookId: string,
  cursor: string | null = null,
  limit = 20,
): Promise<FollowPage> {
  const sb = db();
  if (!sb) return { rows: [], nextCursor: null };
  let query = sb
    .from("follows")
    .select(
      "created_at, profiles!follows_following_id_fkey(id, display_name, xp, plan_count, streak_days, is_private)",
    )
    .eq("follower_id", cookId)
    .order("created_at", { ascending: false })
    .limit(limit + 1);
  if (cursor) query = query.lt("created_at", cursor);
  const { data } = await query;
  return parsePage((data ?? []) as Record<string, unknown>[], limit);
}

/** Everyone whose board the given cook appears on, one cursor page at a time. */
export async function loadFollowers(
  cookId: string,
  cursor: string | null = null,
  limit = 20,
): Promise<FollowPage> {
  const sb = db();
  if (!sb) return { rows: [], nextCursor: null };
  let query = sb
    .from("follows")
    .select(
      "created_at, profiles!follows_follower_id_fkey(id, display_name, xp, plan_count, streak_days, is_private)",
    )
    .eq("following_id", cookId)
    .order("created_at", { ascending: false })
    .limit(limit + 1);
  if (cursor) query = query.lt("created_at", cursor);
  const { data } = await query;
  return parsePage((data ?? []) as Record<string, unknown>[], limit);
}

/** All following rows, for shelf/visibility checks that are not paginated. */
export async function loadAllFollowing(cookId: string): Promise<CookRow[]> {
  const all: CookRow[] = [];
  let cursor: string | null = null;
  do {
    const page = await loadFollowing(cookId, cursor, 100);
    all.push(...page.rows);
    cursor = page.nextCursor;
  } while (cursor);
  return all;
}

/** Incoming pending requests, ready for the accept/decline rows. */
export async function loadFollowRequests(userId: string): Promise<FollowRequestRow[]> {
  const sb = db();
  if (!sb) return [];
  const { data } = await sb
    .from("follow_requests")
    .select(
      "id, created_at, requester, profiles!follow_requests_requester_fkey(id, display_name, xp, plan_count, streak_days, is_private)",
    )
    .eq("target", userId)
    .eq("status", "pending")
    .order("created_at", { ascending: false });
  return ((data ?? []) as Record<string, unknown>[])
    .map((r) => {
      const cook = toCook(r.profiles);
      return cook
        ? { ...cook, requestId: String(r.id), requestedAt: String(r.created_at) }
        : null;
    })
    .filter((r): r is FollowRequestRow => Boolean(r));
}

export async function acceptFollowRequest(requestId: string): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage is not configured for this build.");
  const { error } = await sb.rpc("accept_follow_request", { p_request: requestId });
  if (error) throw new Error(error.message);
}

export async function declineFollowRequest(requestId: string): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage is not configured for this build.");
  const { error } = await sb.rpc("decline_follow_request", { p_request: requestId });
  if (error) throw new Error(error.message);
}

/**
 * Counts of a cook's following and followers. Reads the join table directly
 * so the counts stay honest when profiles are slow or missing.
 */
export async function loadCrewCounts(
  cookId: string,
): Promise<{ following: number; followers: number }> {
  const sb = db();
  if (!sb) return { following: 0, followers: 0 };
  const [{ count: following }, { count: followers }] = await Promise.all([
    sb.from("follows").select("*", { count: "exact", head: true }).eq("follower_id", cookId),
    sb.from("follows").select("*", { count: "exact", head: true }).eq("following_id", cookId),
  ]);
  return { following: following ?? 0, followers: followers ?? 0 };
}

/**
 * Suggested cooks to follow: active public profiles you do not follow and
 * have not already asked to follow, most experienced first.
 */
export async function loadSuggestions(
  myId: string | null,
  limit = 12,
): Promise<CookRow[]> {
  const sb = db();
  if (!sb) return [];
  const base = sb
    .from("profiles")
    .select("id, display_name, xp, plan_count, streak_days, is_private")
    .eq("is_private", false)
    .gt("xp", 0)
    .order("xp", { ascending: false })
    .limit(limit + 20);
  const { data } = await base;
  if (!data) return [];
  let rows = data as CookRow[];
  if (myId) {
    const blocked = await loadBlockedIds(myId);
    rows = rows.filter((r) => r.id !== myId && !blocked.has(r.id));
    if (rows.length) {
      const [{ data: mine }, { data: pending }] = await Promise.all([
        sb.from("follows").select("following_id").eq("follower_id", myId),
        sb
          .from("follow_requests")
          .select("target")
          .eq("requester", myId)
          .eq("status", "pending"),
      ]);
      const followedMine = new Set((mine ?? []).map((r) => String(r.following_id)));
      const askedMine = new Set((pending ?? []).map((r) => String(r.target)));
      rows = rows.filter((r) => !followedMine.has(r.id) && !askedMine.has(r.id));
    }
  }
  return rows.slice(0, limit);
}
