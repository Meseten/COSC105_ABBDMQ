"use client";

import { db } from "./db";

export interface BlockedCook {
  id: string;
  display_name: string;
  avatar_url: string | null;
  created_at: string;
}

/** Only the blocker can read these rows; the policy enforces the same. */
export async function loadBlockedIds(userId: string | null): Promise<Set<string>> {
  if (!userId) return new Set();
  const sb = db();
  if (!sb) return new Set();
  const { data } = await sb
    .from("blocked_users")
    .select("blocked_id")
    .eq("blocker_id", userId);
  return new Set((data ?? []).map((row) => String(row.blocked_id)));
}

export async function loadBlockedCooks(userId: string): Promise<BlockedCook[]> {
  const sb = db();
  if (!sb) return [];
  const { data } = await sb
    .from("blocked_users")
    .select("blocked_id, created_at")
    .eq("blocker_id", userId)
    .order("created_at", { ascending: false });
  const ids = (data ?? []).map((row) => String(row.blocked_id));
  if (ids.length === 0) return [];
  const { data: profiles } = await sb
    .from("profiles")
    .select("id, display_name, avatar_url")
    .in("id", ids);
  const people = new Map(
    (profiles ?? []).map((p) => [
      String(p.id),
      {
        name: String(p.display_name ?? "A cook"),
        avatar: p.avatar_url ? String(p.avatar_url) : null,
      },
    ]),
  );
  return (data ?? []).map((row) => {
    const id = String(row.blocked_id);
    const cook = people.get(id);
    return {
      id,
      display_name: cook?.name ?? "A cook",
      avatar_url: cook?.avatar ?? null,
      created_at: String(row.created_at),
    };
  });
}

export async function isBlocked(
  userId: string | null,
  blockedId: string,
): Promise<boolean> {
  if (!userId || userId === blockedId) return false;
  const sb = db();
  if (!sb) return false;
  const { data } = await sb
    .from("blocked_users")
    .select("blocked_id")
    .eq("blocker_id", userId)
    .eq("blocked_id", blockedId)
    .maybeSingle();
  return Boolean(data);
}

export async function blockUser(userId: string, blockedId: string): Promise<void> {
  if (userId === blockedId) throw new Error("You cannot block yourself.");
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const { error } = await sb
    .from("blocked_users")
    .insert({ blocker_id: userId, blocked_id: blockedId });
  if (error && error.code !== "23505") throw new Error(error.message);
}

export async function unblockUser(userId: string, blockedId: string): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const { error } = await sb
    .from("blocked_users")
    .delete()
    .eq("blocker_id", userId)
    .eq("blocked_id", blockedId);
  if (error) throw new Error(error.message);
}
