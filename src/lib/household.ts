"use client";

/**
 * A household is a small group of cooks who share one pantry shelf. Plans and
 * grocery ticks stay personal until a later pass. The database functions own
 * invite codes, membership limits and leaving.
 */
import { db } from "./db";
import { getSignedInUserId } from "./plans";

export interface Household {
  id: string;
  name: string;
  inviteCode: string;
  role: "owner" | "member";
  memberCount: number;
}

interface MembershipRow {
  household_id: string;
  role: string;
  households:
    | { id: string; name: string; invite_code: string }
    | { id: string; name: string; invite_code: string }[]
    | null;
}

function one<T>(value: T | T[] | null): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

export async function loadHousehold(): Promise<Household | null> {
  const uid = await getSignedInUserId();
  const sb = uid ? db() : null;
  if (!uid || !sb) return null;
  const { data, error } = await sb
    .from("household_members")
    .select("household_id, role, households(id, name, invite_code)")
    .eq("user_id", uid)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as unknown as MembershipRow;
  const house = one(row.households);
  if (!house) return null;
  const { count } = await sb
    .from("household_members")
    .select("user_id", { count: "exact", head: true })
    .eq("household_id", row.household_id);
  return {
    id: row.household_id,
    name: house.name,
    inviteCode: house.invite_code,
    role: row.role === "owner" ? "owner" : "member",
    memberCount: count ?? 1,
  };
}

export async function createHousehold(name: string): Promise<Household> {
  const sb = db();
  if (!sb) throw new Error("Sign in to start a household.");
  const { error } = await sb.rpc("create_household", { p_name: name.trim() });
  if (error) throw new Error(error.message);
  const house = await loadHousehold();
  if (!house) throw new Error("The household was made but could not be read back.");
  return house;
}

export async function joinHousehold(code: string): Promise<Household> {
  const sb = db();
  if (!sb) throw new Error("Sign in to join a household.");
  const { error } = await sb.rpc("join_household", {
    p_code: code.trim().toUpperCase(),
  });
  if (error) throw new Error(error.message);
  const house = await loadHousehold();
  if (!house) throw new Error("Joined, but the household could not be read back.");
  return house;
}

export async function leaveHousehold(): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Sign in first.");
  const { error } = await sb.rpc("leave_household");
  if (error) throw new Error(error.message);
}
