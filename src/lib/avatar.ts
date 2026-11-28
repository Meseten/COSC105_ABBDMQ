"use client";

import { db } from "./db";
import { photoProblem, removePhoto, uploadPhoto } from "./photos";

/** Uploads to the cook's own folder, then points the profile at the file. */
export async function setAvatar(userId: string, file: File): Promise<string> {
  const problem = photoProblem(file);
  if (problem) throw new Error(problem);
  const url = await uploadPhoto(userId, file);
  const sb = db();
  if (!sb) throw new Error("Storage not configured.");
  const { error } = await sb.from("profiles").update({ avatar_url: url }).eq("id", userId);
  if (error) throw new Error(error.message);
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
