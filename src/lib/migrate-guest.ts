"use client";

/**
 * Guest work is not stranded on the phone: the first real sign-in uploads the
 * local plans, shelf and ticks, then clears the device copies.
 */
import { db } from "./db";
import { clearSyncQueue } from "./sync-queue";

const PLAN_KEY = "pantrypal.plans.v2";
const PANTRY_KEY = "pantrypal.pantry.shelf.v1";
const GROCERY_KEY = "pantrypal.grocery.v2";

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function clear(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Storage blocked; nothing more we can do here.
  }
}

type LocalPlan = {
  id: string;
  title: string;
  createdAt: string;
  pinned?: boolean;
  plan: Record<string, unknown>;
};

type LocalPantry = {
  id: string;
  name: string;
  quantity: string;
  category: string;
  createdAt: string;
};

/** Removes the previous cook's device data on sign-out. */
export function clearLocalKitchen(): void {
  clear(PLAN_KEY);
  clear(PANTRY_KEY);
  clear(GROCERY_KEY);
  clearSyncQueue();
  if (typeof window === "undefined") return;
  // Sweep every user-scoped key, including chat history, search history and
  // form/cook memory. Theme and language stay because they belong to the device.
  try {
    const local: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      if (key === "pantrypal.theme") continue;
      if (key.startsWith("pantrypal.") || key === "coci.search.recent") local.push(key);
    }
    for (const key of local) window.localStorage.removeItem(key);
  } catch {
    // Storage blocked; the explicit keys above are the best effort.
  }
  try {
    const session: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const key = window.sessionStorage.key(i);
      if (!key) continue;
      if (key.startsWith("pantrypal.") || key.startsWith("coci.viewed.")) {
        session.push(key);
      }
    }
    for (const key of session) window.sessionStorage.removeItem(key);
  } catch {
    // Session storage blocked; nothing persists after the tab closes anyway.
  }
}

/** True when there is guest work worth uploading. */
export function hasGuestData(): boolean {
  const plans = readJson<LocalPlan[]>(PLAN_KEY, []);
  const pantry = readJson<LocalPantry[]>(PANTRY_KEY, []);
  const grocery = readJson<Record<string, string[]>>(GROCERY_KEY, {});
  return plans.length > 0 || pantry.length > 0 || Object.keys(grocery).length > 0;
}

/**
 * Uploads local-only work for this account. Each section is cleared only after
 * its upload succeeds, so a network failure can retry on the next sign-in.
 */
export async function migrateGuestData(userId: string): Promise<number> {
  const sb = db();
  if (!sb || !userId) return 0;
  // New accounts get their profile row from this definer function; the shelf
  // rows reference it, so create it before uploading anything.
  await sb.rpc("register_profile");
  let moved = 0;

  const plans = readJson<LocalPlan[]>(PLAN_KEY, []);
  if (plans.length > 0) {
    const rows = plans
      .filter((p) => p && typeof p.id === "string" && p.plan)
      .map((p) => ({
        id: p.id,
        user_id: userId,
        title: String(p.title || "Plan").slice(0, 120),
        pinned: Boolean(p.pinned),
        data: { ...p.plan, request: p.plan.request },
        created_at: p.createdAt || new Date().toISOString(),
      }));
    if (rows.length > 0) {
      const { error } = await sb.from("meal_plans").upsert(rows, { onConflict: "id" });
      if (!error) {
        clear(PLAN_KEY);
        moved += rows.length;
      }
    } else {
      clear(PLAN_KEY);
    }
  }

  const pantry = readJson<LocalPantry[]>(PANTRY_KEY, []);
  if (pantry.length > 0) {
    const rows = pantry
      .filter((p) => p && typeof p.name === "string" && p.name.trim())
      .map((p) => ({
        id: p.id,
        user_id: userId,
        name: p.name.trim().slice(0, 60),
        quantity: String(p.quantity ?? "").slice(0, 30),
        category: String(p.category ?? "other"),
        created_at: p.createdAt || new Date().toISOString(),
      }));
    if (rows.length > 0) {
      const { error } = await sb.from("pantry_items").upsert(rows, { onConflict: "id" });
      if (!error) {
        clear(PANTRY_KEY);
        moved += rows.length;
      }
    } else {
      clear(PANTRY_KEY);
    }
  }

  const grocery = readJson<Record<string, string[]>>(GROCERY_KEY, {});
  const checks = Object.entries(grocery).flatMap(([planId, names]) =>
    (Array.isArray(names) ? names : []).map((itemName) => ({
      user_id: userId,
      plan_id: planId,
      item_name: String(itemName),
      checked: true,
      updated_at: new Date().toISOString(),
    })),
  );
  if (checks.length > 0) {
    const { error } = await sb
      .from("grocery_checks")
      .upsert(checks, { onConflict: "user_id,plan_id,item_name" });
    if (!error) {
      clear(GROCERY_KEY);
      moved += checks.length;
    }
  } else if (Object.keys(grocery).length > 0) {
    clear(GROCERY_KEY);
  }

  return moved;
}
