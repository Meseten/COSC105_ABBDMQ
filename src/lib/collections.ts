"use client";

import { db } from "./db";

export interface BoardCollection {
  id: string;
  name: string;
  createdAt: string;
  count: number;
}

function toCollection(row: Record<string, unknown>, count = 0): BoardCollection {
  return {
    id: String(row.id),
    name: String(row.name ?? "Collection"),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    count,
  };
}

/** Named shelves over the want-to-try list, newest first. */
export async function loadCollections(userId: string): Promise<BoardCollection[]> {
  const sb = db();
  if (!sb) return [];
  const { data, error } = await sb
    .from("board_collections")
    .select("id, name, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error || !data) return [];
  const collections = data.map((r) => toCollection(r as Record<string, unknown>));
  if (collections.length === 0) return [];
  const { data: items } = await sb
    .from("board_collection_items")
    .select("collection_id")
    .eq("user_id", userId);
  const counts = new Map<string, number>();
  for (const item of items ?? []) {
    const id = String(item.collection_id);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return collections.map((c) => ({ ...c, count: counts.get(c.id) ?? 0 }));
}

export async function createCollection(
  userId: string,
  name: string,
): Promise<BoardCollection> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const clean = name.trim().slice(0, 40);
  if (clean.length < 1) throw new Error("Name the collection first.");
  const { data, error } = await sb
    .from("board_collections")
    .insert({ user_id: userId, name: clean })
    .select("id, name, created_at")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Could not create that collection.");
  return toCollection(data as Record<string, unknown>);
}

export async function deleteCollection(id: string, userId: string): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const { error } = await sb
    .from("board_collections")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
}

/** Put a saved board into a collection; already there is not an error. */
export async function addToCollection(
  collectionId: string,
  postId: string,
  userId: string,
): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const { error } = await sb
    .from("board_collection_items")
    .insert({ collection_id: collectionId, post_id: postId, user_id: userId });
  if (error && error.code !== "23505") throw new Error(error.message);
}

export async function removeFromCollection(
  collectionId: string,
  postId: string,
  userId: string,
): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const { error } = await sb
    .from("board_collection_items")
    .delete()
    .eq("collection_id", collectionId)
    .eq("post_id", postId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
}

/** Post ids inside one collection, newest first. */
export async function collectionPostIds(
  collectionId: string,
  userId: string,
): Promise<string[]> {
  const sb = db();
  if (!sb) return [];
  const { data } = await sb
    .from("board_collection_items")
    .select("post_id")
    .eq("collection_id", collectionId)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  return (data ?? []).map((r) => String(r.post_id));
}
