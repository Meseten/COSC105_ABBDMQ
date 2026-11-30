"use client";

/**
 * The pantry shelf: ingredients you already own. Signed-in cooks sync it to
 * Supabase, everyone else keeps it on this device. Either way the planner can
 * pull the list in one tap.
 */
import { db } from "./db";
import { getSignedInUserId } from "./plans";
import { flushSyncQueue, queueSync, registerSyncExecutor, type SyncStatus } from "./sync-queue";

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

/** The shelf, account first, device cache when signed out or unreachable. */
export async function loadPantry(): Promise<PantryItem[]> {
  const uid = await getSignedInUserId();
  const sb = uid ? db() : null;
  if (!uid || !sb) return readLocal();
  await flushSyncQueue();
  const { data, error } = await sb
    .from("pantry_items")
    .select("id, name, quantity, category, created_at")
    .eq("user_id", uid)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error || !data) return readLocal();
  const items = (data as Record<string, unknown>[]).map(toItem);
  writeLocal(items);
  return items;
}

function cleanCategory(value: string | undefined): string {
  return PANTRY_CATEGORIES.includes(value as (typeof PANTRY_CATEGORIES)[number])
    ? (value ?? "other")
    : "other";
}

export async function addPantryItem(input: {
  name: string;
  quantity?: string;
  category?: string;
}): Promise<PantryItem & { syncStatus: SyncStatus }> {
  const name = input.name.trim().slice(0, 60);
  if (!name) throw new Error("Name the ingredient first.");
  const item: PantryItem = {
    id: crypto.randomUUID(),
    name,
    quantity: (input.quantity ?? "").trim().slice(0, 30),
    category: cleanCategory(input.category),
    createdAt: new Date().toISOString(),
  };
  const uid = await getSignedInUserId();
  const sb = uid ? db() : null;
  if (!uid || !sb) {
    writeLocal([item, ...readLocal()]);
    return { ...item, syncStatus: "local" };
  }
  const { error } = await sb.from("pantry_items").insert({
    id: item.id,
    user_id: uid,
    name: item.name,
    quantity: item.quantity,
    category: item.category,
  });
  writeLocal([item, ...readLocal().filter((i) => i.id !== item.id)]);
  if (error) {
    queueSync("pantry-add", { item });
    return { ...item, syncStatus: "queued" };
  }
  return { ...item, syncStatus: "synced" };
}

/** Changes the name, amount or kind of a shelf row. */
export async function updatePantryItem(
  id: string,
  patch: { name?: string; quantity?: string; category?: string },
): Promise<{ item: PantryItem; syncStatus: SyncStatus } | null> {
  const current = readLocal().find((i) => i.id === id);
  if (!current) return null;
  const name = (patch.name ?? current.name).trim().slice(0, 60);
  if (!name) throw new Error("Name the ingredient first.");
  const next: PantryItem = {
    ...current,
    name,
    quantity: (patch.quantity ?? current.quantity).trim().slice(0, 30),
    category: cleanCategory(patch.category ?? current.category),
  };
  writeLocal(readLocal().map((i) => (i.id === id ? next : i)));
  const uid = await getSignedInUserId();
  const sb = uid ? db() : null;
  if (!uid || !sb) return { item: next, syncStatus: "local" };
  const { error } = await sb
    .from("pantry_items")
    .update({ name: next.name, quantity: next.quantity, category: next.category })
    .eq("id", id)
    .eq("user_id", uid);
  if (error) return { item: next, syncStatus: queueSync("pantry-update", { id, patch: next }) };
  return { item: next, syncStatus: "synced" };
}

export async function removePantryItem(id: string): Promise<SyncStatus> {
  writeLocal(readLocal().filter((i) => i.id !== id));
  const uid = await getSignedInUserId();
  const sb = uid ? db() : null;
  if (!uid || !sb) return "local";
  const { error } = await sb
    .from("pantry_items")
    .delete()
    .eq("id", id)
    .eq("user_id", uid);
  if (error) return queueSync("pantry-remove", { id });
  return "synced";
}

function normalizeName(value: string): string {
  let name = value
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (name.endsWith("ies")) name = `${name.slice(0, -3)}y`;
  else if (name.endsWith("oes")) name = name.slice(0, -2);
  else if (name.endsWith("ses")) name = name.slice(0, -2);
  else if (name.endsWith("s") && !name.endsWith("ss")) name = name.slice(0, -1);
  return name;
}

registerSyncExecutor(["pantry-add", "pantry-remove", "pantry-update"], async (op) => {
  const sb = db();
  const uid = await getSignedInUserId();
  if (!sb || !uid) throw new Error("Sign in to finish syncing the pantry.");
  if (op.kind === "pantry-add") {
    const item = op.payload.item as PantryItem;
    const { error } = await sb.from("pantry_items").insert({
      id: item.id,
      user_id: uid,
      name: item.name,
      quantity: item.quantity,
      category: item.category,
    });
    if (error && error.code !== "23505") throw new Error(error.message);
    return;
  }
  if (op.kind === "pantry-remove") {
    const { error } = await sb
      .from("pantry_items")
      .delete()
      .eq("id", String(op.payload.id))
      .eq("user_id", uid);
    if (error) throw new Error(error.message);
    return;
  }
  const item = op.payload.patch as PantryItem;
  const { error } = await sb
    .from("pantry_items")
    .update({ name: item.name, quantity: item.quantity, category: item.category })
    .eq("id", item.id)
    .eq("user_id", uid);
  if (error) throw new Error(error.message);
});

/**
 * "I cooked this": remove the pantry rows a plan says it used. Matching is
 * forgiving (case and simple plurals), and a name with no row is skipped.
 */
export async function deductPantry(names: string[]): Promise<number> {
  const wanted = new Set(
    names.map((n) => n.trim().toLowerCase()).filter(Boolean),
  );
  if (wanted.size === 0) return 0;
  const items = await loadPantry();
  const matches = items.filter((item) => {
    const name = item.name.trim().toLowerCase();
    if (wanted.has(name)) return true;
    return [...wanted].some(
      (w) => w.length > 2 && (name.includes(w) || w.includes(name)),
    );
  });
  for (const item of matches) await removePantryItem(item.id);
  return matches.length;
}

/** Adds groceries you just bought, skipping names already on the shelf. */
export async function restockPantry(names: string[]): Promise<number> {
  const clean = [...new Set(names.map((n) => n.trim().slice(0, 60)).filter(Boolean))];
  if (clean.length === 0) return 0;
  const existing = new Set((await loadPantry()).map((i) => normalizeName(i.name)));
  const fresh = clean.filter((n) => !existing.has(normalizeName(n)));
  for (const name of fresh) {
    await addPantryItem({ name, category: "other" });
    existing.add(normalizeName(name));
  }
  return fresh.length;
}
