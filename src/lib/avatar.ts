"use client";

import { db } from "./db";
import { photoProblem, removePhoto, squarePhoto, uploadPhoto } from "./photos";

/** Uploads to the cook's own folder, then points the profile at the file. */
export async function setAvatar(userId: string, file: File): Promise<string> {
  const problem = photoProblem(file);
  if (problem) throw new Error(problem);
  const cropped = await squarePhoto(file);
  const url = await uploadPhoto(userId, cropped);
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const { data: current } = await sb
    .from("profiles")
    .select("avatar_url")
    .eq("id", userId)
    .maybeSingle();
  const previous = current?.avatar_url ? String(current.avatar_url) : null;
  const { error } = await sb.from("profiles").update({ avatar_url: url }).eq("id", userId);
  if (error) {
    await removePhoto(url);
    throw new Error(error.message);
  }
  if (previous && previous !== url) await removePhoto(previous);
  window.dispatchEvent(new Event("coci:profile-updated"));
  return url;
}

/** Clears the photo and best-effort deletes the file behind it. */
export async function clearAvatar(userId: string, currentUrl: string | null): Promise<void> {
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const { error } = await sb.from("profiles").update({ avatar_url: null }).eq("id", userId);
  if (error) throw new Error(error.message);
  window.dispatchEvent(new Event("coci:profile-updated"));
  if (currentUrl) await removePhoto(currentUrl);
}
