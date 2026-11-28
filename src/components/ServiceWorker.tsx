"use client";

import { useEffect } from "react";

/**
 * Registers the offline shell. Development keeps no service worker so
 * hot reload and fresh assets are never served from a stale cache.
 */
export default function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/sw.js").catch(() => {
      // Offline support is a bonus, never a blocker.
    });
  }, []);
  return null;
}
