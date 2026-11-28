"use client";

/**
 * The pantry shelf: ingredients you already own. Signed-in cooks sync it to
 * Supabase, everyone else keeps it on this device. Either way the planner can
 * pull the list in one tap.
 */
import { db } from "./db";
import { getSignedInUserId } from "./plans";

export interface PantryItem {
  id: string;
  name: string;
  quantity: string;
  category: string;
  createdAt: string;
}

export const PANTRY_CATEGORIES = [
  "vegetables",
  "protein",
  "grains",
  "spices",
  "dairy",
  "other",
] as const;

const KEY = "pantrypal.pantry.shelf.v1";

function readLocal(): PantryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as PantryItem[]) : [];
  } catch {
    return [];
  }
}

function writeLocal(items: PantryItem[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(items.slice(0, 200)));
  } catch {
    // Storage blocked; the shelf still works this visit.
  }
}

function toItem(row: Record<string, unknown>): PantryItem {
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    quantity: String(row.quantity ?? ""),
    category: String(row.category ?? "other"),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

/** The shelf, account first, device when signed out or unreachable. */
export async function loadPantry(): Promise<PantryItem[]> {
  const uid = await getSignedInUserId();
  const sb = uid ? db() : null;
  if (!uid || !sb) return readLocal();
  const { data, error } = await sb
    .from("pantry_items")
    .select("id, name, quantity, category, created_at")
    .eq("user_id", uid)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error || !data) return readLocal();
  return (data as Record<string, unknown>[]).map(toItem);
}

export async function addPantryItem(input: {
  name: string;
  quantity?: string;
  category?: string;
}): Promise<PantryItem> {
  const name = input.name.trim().slice(0, 60);
  if (!name) throw new Error("Name the ingredient first.");
  const item: PantryItem = {
    id: crypto.randomUUID(),
    name,
    quantity: (input.quantity ?? "").trim().slice(0, 30),
    category: PANTRY_CATEGORIES.includes(
      (input.category ?? "other") as (typeof PANTRY_CATEGORIES)[number],
    )
      ? (input.category ?? "other")
      : "other",
    createdAt: new Date().toISOString(),
  };
  writeLocal([item, ...readLocal()]);
  const uid = await getSignedInUserId();
  const sb = uid ? db() : null;
  if (uid && sb) {
    const { error } = await sb.from("pantry_items").insert({
      id: item.id,
      user_id: uid,
      name: item.name,
      quantity: item.quantity,
      category: item.category,
    });
    if (error) throw new Error(error.message);
  }
  return item;
}

export async function removePantryItem(id: string): Promise<void> {
  writeLocal(readLocal().filter((i) => i.id !== id));
  const uid = await getSignedInUserId();
  const sb = uid ? db() : null;
  if (uid && sb) {
    const { error } = await sb
      .from("pantry_items")
      .delete()
      .eq("id", id)
      .eq("user_id", uid);
    if (error) throw new Error(error.message);
  }
}

/** Adds groceries you just bought, skipping names already on the shelf. */
export async function restockPantry(names: string[]): Promise<number> {
  const clean = [...new Set(names.map((n) => n.trim().slice(0, 60)).filter(Boolean))];
  if (clean.length === 0) return 0;
  const existing = new Set((await loadPantry()).map((i) => i.name.toLowerCase()));
  const fresh = clean.filter((n) => !existing.has(n.toLowerCase()));
  for (const name of fresh) {
    await addPantryItem({ name, category: "other" });
  }
  return fresh.length;
}
