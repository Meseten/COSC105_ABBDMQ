"use client";

/**
 * Grocery ticks per plan. On this device always, on the account when there is
 * one, so the same list opens on the phone at the market.
 */
import { db } from "./db";
import { getSignedInUserId } from "./plans";

const KEY = "pantrypal.grocery.v2";

type LocalMap = Record<string, string[]>;

function readLocal(): LocalMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? (parsed as LocalMap) : {};
  } catch {
    return {};
  }
}

function writeLocal(map: LocalMap): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    // Storage blocked; ticks still work this visit.
  }
}

export async function loadChecks(planId: string): Promise<string[]> {
  const uid = await getSignedInUserId();
  const sb = uid ? db() : null;
  if (uid && sb) {
    const { data, error } = await sb
      .from("grocery_checks")
      .select("item_name")
      .eq("user_id", uid)
      .eq("plan_id", planId)
      .eq("checked", true);
    if (!error) return (data ?? []).map((r) => String(r.item_name));
  }
  return readLocal()[planId] ?? [];
}

export async function saveChecks(planId: string, names: string[]): Promise<void> {
  const map = readLocal();
  map[planId] = names;
  writeLocal(map);
  const uid = await getSignedInUserId();
  const sb = uid ? db() : null;
  if (!uid || !sb) return;
  const all = await sb
    .from("grocery_checks")
    .select("item_name")
    .eq("user_id", uid)
    .eq("plan_id", planId);
  const before = new Set((all.data ?? []).map((r) => String(r.item_name)));
  const after = new Set(names);
  const gone = [...before].filter((n) => !after.has(n));
  if (gone.length) {
    await sb
      .from("grocery_checks")
      .delete()
      .eq("user_id", uid)
      .eq("plan_id", planId)
      .in("item_name", gone);
  }
  if (names.length) {
    await sb.from("grocery_checks").upsert(
      names.map((item_name) => ({
        user_id: uid,
        plan_id: planId,
        item_name,
        checked: true,
        updated_at: new Date().toISOString(),
      })),
      { onConflict: "user_id,plan_id,item_name" },
    );
  }
}
