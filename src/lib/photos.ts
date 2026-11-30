"use client";

import { db } from "./db";

const MAX_BYTES = 8_000_000; // a cooking phone photo, shrunk below 8MB
const MAX_EDGE = 1600;
const OK_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

/** Guard the file client-side; storage policies do the real gating. */
export function photoProblem(file: File): string | null {
  if (!OK_TYPES.has(file.type)) return "Photos work as JPG, PNG or WebP.";
  if (file.size > MAX_BYTES) return "That photo is too big. Keep it under 8MB.";
  return null;
}

/**
 * Center-crop a photo to a square before it becomes an avatar. The full
 * photo stays untouched; only the copy uploaded for the profile changes.
 */
export async function squarePhoto(file: File): Promise<File> {
  if (typeof document === "undefined") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = side;
    canvas.height = side;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(
      bitmap,
      Math.max(0, (bitmap.width - side) / 2),
      Math.max(0, (bitmap.height - side) / 2),
      side,
      side,
      0,
      0,
      side,
      side,
    );
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", 0.9),
    );
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + "-square.jpg", {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}

/**
 * Downscale a phone photo to 1600px on the long edge and re-encode every
 * upload through a canvas. The canvas pass is what strips EXIF/GPS metadata;
 * an original file is never returned for upload, even when it is already
 * small. GIF was dropped because it cannot take this privacy pass.
 */
export async function preparePhoto(file: File): Promise<File> {
  if (typeof document === "undefined") {
    throw new Error("Photos can only be prepared in the browser.");
  }
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      throw new Error("This browser cannot prepare photos. Try another browser.");
    }
    // JPEG has no alpha channel; paint white first so transparent PNGs do not
    // acquire black corners.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", 0.85),
    );
    if (!blob) throw new Error("Could not read that photo. Try another file.");
    const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], name, { type: "image/jpeg", lastModified: Date.now() });
  } catch (err) {
    if (err instanceof Error && /photo|browser|read/i.test(err.message)) throw err;
    throw new Error("Could not read that photo. Try a JPG, PNG or WebP.");
  }
}

/** Uploads under the signed-in cook's own folder so storage policies hold. */
export async function uploadPhoto(userId: string, raw: File): Promise<string> {
  const sb = db();
  if (!sb) throw new Error("Sign in first to attach a photo.");
  const rawProblem = photoProblem(raw);
  if (rawProblem) throw new Error(rawProblem);
  const file = await preparePhoto(raw);
  // Re-check after the canvas pass; the bucket enforces the same limits.
  const problem = photoProblem(file);
  if (problem) throw new Error(problem);
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "jpg";
  const safe = ext === "jpeg" ? "jpg" : ext.replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `${userId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${safe}`;
  const { error } = await sb.storage
    .from("coci-photos")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(error.message);
  const { data } = sb.storage.from("coci-photos").getPublicUrl(path);
  return data.publicUrl;
}

/** Deletes a cook's own photo; failures never block the caller. */
export async function removePhoto(publicUrl: string): Promise<void> {
  const sb = db();
  if (!sb) return;
  const marker = "/object/public/";
  const at = publicUrl.indexOf(marker);
  if (at < 0) return;
  await sb.storage.from("coci-photos").remove([publicUrl.slice(at + marker.length)]);
}
