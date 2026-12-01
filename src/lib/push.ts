"use client";

import { authHeaders } from "./api";

const PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function keyBytes(value: string): Uint8Array {
  const padded = (value + "=".repeat((4 - (value.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

export function pushConfigured(): boolean {
  return Boolean(PUBLIC_KEY);
}

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

async function pushRegistration(): Promise<ServiceWorkerRegistration | null> {
  const existing = await navigator.serviceWorker.getRegistration().catch(() => null);
  if (existing) return existing;
  // The worker registers after hydration. Wait briefly so a reload does not
  // show "off" for a device that is already subscribed, but do not hang when
  // the app is running in development without a worker.
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1_500)),
  ]).catch(() => null);
}

/** Whether this browser already holds a subscription for the current worker. */
export async function hasPushSubscription(): Promise<boolean> {
  if (!pushSupported()) return false;
  try {
    const reg = await pushRegistration();
    return Boolean(await reg?.pushManager.getSubscription());
  } catch {
    return false;
  }
}

export type PushResult = "ok" | "unsupported" | "denied" | "unconfigured" | "failed";

/** Ask the browser, subscribe, and store the endpoint against this cook. */
export async function enablePush(): Promise<PushResult> {
  if (!pushSupported()) return "unsupported";
  if (!PUBLIC_KEY) return "unconfigured";
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return "denied";
    const reg = await pushRegistration();
    if (!reg) return "failed";
    const existing = await reg.pushManager.getSubscription();
    const sub =
      existing ??
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(PUBLIC_KEY) as BufferSource,
      }));
    const json = sub.toJSON();
    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify({
        endpoint: json.endpoint,
        keys: json.keys,
      }),
    });
    if (!res.ok) {
      // Do not leave a browser subscription that the server does not know
      // about; the next attempt should start clean.
      await sub.unsubscribe().catch(() => undefined);
      return "failed";
    }
    return "ok";
  } catch {
    return "failed";
  }
}

/** Remove the endpoint from the account and from the browser. */
export async function disablePush(): Promise<PushResult> {
  if (!pushSupported()) return "unsupported";
  try {
    const reg = await pushRegistration();
    if (!reg) return "failed";
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return "ok";
    const res = await fetch("/api/push/subscribe", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", ...(await authHeaders()) },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    });
    if (!res.ok) return "failed";
    await sub.unsubscribe();
    return "ok";
  } catch {
    return "failed";
  }
}
