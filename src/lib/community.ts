"use client";

import { db } from "./db";
import { loadBlockedIds } from "./blocks";
import { removePhoto } from "./photos";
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
  version: number;
  liked: boolean;
}

export class PlanConflictError extends Error {
  constructor() {
    super("Another cook saved first. Your edit was not saved. The board now shows their change.");
    this.name = "PlanConflictError";
  }
}

export const BOARD_PAGE_SIZE = 12;
export type BoardSort = "new" | "loved" | "trending";

export type BoardPage = {
  rows: PublicPlan[];
  nextCursor: string | null;
};

type BoardCursor = { createdAt: string; id: string; value: number };

function encodeBoardCursor(cursor: BoardCursor): string {
  return btoa(JSON.stringify(cursor));
}

function decodeBoardCursor(cursor: string): BoardCursor | null {
  try {
    const parsed = JSON.parse(atob(cursor)) as Partial<BoardCursor>;
    return typeof parsed.createdAt === "string" &&
      typeof parsed.id === "string" &&
      typeof parsed.value === "number"
      ? { createdAt: parsed.createdAt, id: parsed.id, value: parsed.value }
      : null;
  } catch {
    return null;
  }
}

/**
 * Fetches one public board page with my likes marked. The cursor is the last
 * row's (sort value, created_at, id), not an offset, so a new post arriving
 * while I scroll cannot duplicate rows on the next page.
 */
export async function loadPublicPlans(
  userId: string | null,
  cursor: string | null = null,
  sort: BoardSort = "new",
  limit = BOARD_PAGE_SIZE,
): Promise<BoardPage> {
  const sb = db();
  if (!sb) return { rows: [], nextCursor: null };

  const sortKey = sort === "loved" ? "like_count" : sort === "trending" ? "view_count" : "created_at";
  let query = sb
    .from("shared_plans")
    .select("id, created_at, title, plan, like_count, user_id, visibility, photo_url, tags, view_count, version")
    .is("hidden_at", null);
  const previous = cursor ? decodeBoardCursor(cursor) : null;
  if (previous) {
    query =
      sort === "new"
        ? query.or(
            `created_at.lt.${previous.createdAt},and(created_at.eq.${previous.createdAt},id.lt.${previous.id})`,
          )
        : query.or(
            `${sortKey}.lt.${previous.value},and(${sortKey}.eq.${previous.value},created_at.lt.${previous.createdAt}),and(${sortKey}.eq.${previous.value},created_at.eq.${previous.createdAt},id.lt.${previous.id})`,
          );
  }
  const { data, error } = await query
    .order(sortKey, { ascending: false })
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);
  if (error || !data) return { rows: [], nextCursor: null };

  const hasMore = data.length > limit;
  const pageRows = hasMore ? data.slice(0, limit) : data;
  const last = pageRows[pageRows.length - 1];
  const nextCursor =
    hasMore && last
      ? encodeBoardCursor({
          createdAt: String(last.created_at ?? ""),
          id: String(last.id),
          value: Number(last[sortKey] ?? 0),
        })
      : null;
  const blocked = await loadBlockedIds(userId);
  const rows = (pageRows as Record<string, unknown>[]).filter(
    (row) => !blocked.has(String(row.user_id)),
  );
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

  return {
    rows: rows.map((r) => ({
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
      version: Number(r.version ?? 1),
      liked: liked.has(String(r.id)),
    })),
    nextCursor,
  };
}

export async function loadOnePublicPlan(
  id: string,
  userId: string | null,
): Promise<PublicPlan | null> {
  const sb = db();
  if (!sb) return null;
  const { data, error } = await sb
    .from("shared_plans")
    .select("id, created_at, title, plan, like_count, user_id, visibility, photo_url, tags, view_count, version")
    .eq("id", id)
    .is("hidden_at", null)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as Record<string, unknown>;
  if (userId) {
    const blocked = await loadBlockedIds(userId);
    if (blocked.has(String(row.user_id))) return null;
  }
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
    version: Number(row.version ?? 1),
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
  const { data: current } = await sb
    .from("shared_plans")
    .select("photo_url")
    .eq("id", id)
    .maybeSingle();
  const previous = current?.photo_url ? String(current.photo_url) : null;
  const { error } = await sb.from("shared_plans").update(clean).eq("id", id);
  if (error) throw new Error(error.message);
  if (
    clean.photo_url !== undefined &&
    previous &&
    previous !== clean.photo_url
  ) {
    await removePhoto(previous);
  }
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
  // The plan_likes trigger writes the bell and removes it on unlike.
}

export async function deleteSharedPlan(planId: string, userId: string): Promise<void> {
  const sb = db();
  if (!sb) return;
  const { data: current } = await sb
    .from("shared_plans")
    .select("photo_url")
    .eq("id", planId)
    .eq("user_id", userId)
    .maybeSingle();
  const previous = current?.photo_url ? String(current.photo_url) : null;
  const { error } = await sb
    .from("shared_plans")
    .delete()
    .eq("id", planId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  if (previous) await removePhoto(previous);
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

/** A seated editor changes one meal on the shared board. Last save wins. */
export async function updateSharedMeal(
  planId: string,
  day: number,
  slot: "breakfast" | "lunch" | "dinner",
  patch: { name: string; description: string },
  expectedVersion: number,
): Promise<MealPlanResult> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const name = patch.name.trim().slice(0, 80);
  if (name.length < 2) throw new Error("Give the meal a name.");
  const description = patch.description.trim().slice(0, 500);
  const { data, error } = await sb
    .from("shared_plans")
    .select("plan")
    .eq("id", planId)
    .maybeSingle();
  if (error || !data?.plan) throw new Error(error?.message ?? "Could not read that board.");
  const plan = data.plan as MealPlanResult;
  const index = plan.mealPlan.findIndex((item) => item.day === day);
  if (index < 0) throw new Error("That day is not on this plan.");
  const next: MealPlanResult = {
    ...plan,
    mealPlan: plan.mealPlan.map((item, i) =>
      i === index
        ? {
            ...item,
            meals: {
              ...item.meals,
              [slot]: { ...item.meals[slot], name, description },
            },
          }
        : item,
    ),
  };
  const { data: written, error: writeError } = await sb
    .from("shared_plans")
    .update({ plan: next, version: expectedVersion + 1 })
    .eq("id", planId)
    .eq("version", expectedVersion)
    .select("id");
  if (writeError) throw new Error(writeError.message);
  if (!written?.length) throw new PlanConflictError();
  return next;
}

export interface PlanClaim {
  itemName: string;
  userId: string;
  name: string;
}

/** Shopping-line claims for one shared board, with cook names. */
export async function loadPlanClaims(planId: string): Promise<PlanClaim[]> {
  const sb = db();
  if (!sb) return [];
  const { data, error } = await sb
    .from("plan_claims")
    .select("item_name, user_id")
    .eq("plan_id", planId);
  if (error) throw new Error(error.message);
  if (!data?.length) return [];
  const ids = [...new Set(data.map((row) => String(row.user_id)))];
  const { data: profiles } = await sb
    .from("profiles")
    .select("id, display_name")
    .in("id", ids);
  const names = new Map(
    (profiles ?? []).map((p) => [String(p.id), String(p.display_name ?? "A cook")]),
  );
  return data.map((row) => ({
    itemName: String(row.item_name),
    userId: String(row.user_id),
    name: names.get(String(row.user_id)) ?? "A cook",
  }));
}

export async function claimShoppingItem(planId: string, itemName: string): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Sign in to claim a line.");
  const { data } = await sb.auth.getUser();
  const uid = data.user?.id ?? null;
  if (!uid) throw new Error("Sign in to claim a line.");
  const { error } = await sb.from("plan_claims").insert({
    plan_id: planId,
    item_name: itemName.trim().slice(0, 120),
    user_id: uid,
  });
  if (error && error.code !== "23505") throw new Error(error.message);
}

export async function releaseShoppingItem(planId: string, itemName: string): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const { error } = await sb
    .from("plan_claims")
    .delete()
    .eq("plan_id", planId)
    .eq("item_name", itemName);
  if (error) throw new Error(error.message);
}

export interface PlanCollaborator {
  userId: string;
  name: string | null;
  avatar: string | null;
  role: "editor" | "viewer";
  note: string;
}

export interface CookHit {
  id: string;
  name: string;
  avatar: string | null;
}

/** The cooks seated at one shared board, owner first. */
export async function loadCollaborators(planId: string): Promise<PlanCollaborator[]> {
  const sb = db();
  if (!sb) return [];
  const { data, error } = await sb
    .from("plan_collaborators")
    .select("user_id, role, note")
    .eq("plan_id", planId)
    .limit(20);
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) return [];
  const ids = data.map((r) => String(r.user_id));
  const { data: profiles } = await sb
    .from("profiles")
    .select("id, display_name, avatar_url")
    .in("id", ids);
  const byId = new Map(
    (profiles ?? []).map((p) => [
      String(p.id),
      p as { display_name?: string | null; avatar_url?: string | null },
    ]),
  );
  return data.map((r) => {
    const id = String(r.user_id);
    const profile = byId.get(id);
    return {
      userId: id,
      name: profile?.display_name ?? null,
      avatar: profile?.avatar_url ? String(profile.avatar_url) : null,
      role: r.role === "viewer" ? "viewer" : "editor",
      note: String(r.note ?? ""),
    };
  });
}

/** Finds cooks by display name for an owner's invite. Two letters minimum. */
export async function findCooks(term: string): Promise<CookHit[]> {
  const sb = db();
  const q = term.trim().slice(0, 40);
  if (!sb || q.length < 2) return [];
  const { data, error } = await sb
    .from("profiles")
    .select("id, display_name, avatar_url")
    .ilike("display_name", `%${q}%`)
    .limit(5);
  if (error || !data) return [];
  return data.map((p) => ({
    id: String(p.id),
    name: String(p.display_name ?? "A cook"),
    avatar: p.avatar_url ? String(p.avatar_url) : null,
  }));
}

/** Owner seats another cook at the board; the database checks the owner. */
export async function inviteCollaborator(planId: string, cookId: string): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Sign in to invite a cook.");
  const { data } = await sb.auth.getUser();
  const uid = data.user?.id ?? null;
  if (!uid) throw new Error("Sign in to invite a cook.");
  const { error } = await sb.from("plan_collaborators").insert({
    plan_id: planId,
    user_id: cookId,
    role: "editor",
    note: "",
    invited_by: uid,
  });
  if (error && error.code !== "23505") throw new Error(error.message);
}

export async function removeCollaborator(planId: string, cookId: string): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const { error } = await sb
    .from("plan_collaborators")
    .delete()
    .eq("plan_id", planId)
    .eq("user_id", cookId);
  if (error) throw new Error(error.message);
}

/** A cook writes their own note on the shared board. */
export async function saveCollaboratorNote(planId: string, note: string): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const { data } = await sb.auth.getUser();
  const uid = data.user?.id ?? null;
  if (!uid) throw new Error("Sign in to write a note.");
  const { error } = await sb
    .from("plan_collaborators")
    .update({ note: note.trim().slice(0, 500) })
    .eq("plan_id", planId)
    .eq("user_id", uid);
  if (error) throw new Error(error.message);
}

export interface ChatMessageRow {
  id: number;
  user_id: string;
  content: string;
  created_at: string;
}

export type ChatHistoryPage = {
  rows: ChatMessageRow[];
  nextCursor: string | null;
};

/** One page of chat, oldest-to-newest. The cursor is the oldest message id. */
export async function loadChatHistory(
  before?: string | null,
  limit = 60,
): Promise<ChatHistoryPage> {
  const sb = db();
  if (!sb) return { rows: [], nextCursor: null };
  let query = sb
    .from("chat_messages")
    .select("id, user_id, content, created_at")
    .order("id", { ascending: false })
    .limit(limit + 1);
  if (before) query = query.lt("id", Number(before));
  const { data, error } = await query;
  if (error || !data) return { rows: [], nextCursor: null };
  const hasMore = data.length > limit;
  const page = (hasMore ? data.slice(0, limit) : data) as ChatMessageRow[];
  const oldest = page[page.length - 1];
  return {
    rows: page.reverse(),
    nextCursor: hasMore && oldest ? String(oldest.id) : null,
  };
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
