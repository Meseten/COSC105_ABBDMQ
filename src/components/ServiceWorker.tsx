"use client";

import { useEffect } from "react";
import toast from "react-hot-toast";

/**
 * Registers the offline shell. Development keeps no service worker so
 * hot reload and fresh assets are never served from a stale cache.
 *
 * Updates wait for a clear prompt: swapping the controller mid-session can
 * leave the open document asking for chunks the new build no longer has.
 */
export default function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    let refreshing = false;
    let hadController = Boolean(navigator.serviceWorker.controller);
    let stopped = false;

    const onControllerChange = () => {
      if (!hadController || refreshing) return;
      refreshing = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

    const offerUpdate = (registration: ServiceWorkerRegistration) => {
      if (stopped || !hadController) return;
      toast(
        (t) => (
          <span className="flex items-center gap-3">
            <span>New version of coci is ready.</span>
            <button
              type="button"
              onClick={() => {
                toast.dismiss(t.id);
                registration.waiting?.postMessage({ type: "coci:skip-waiting" });
              }}
              className="rounded-full bg-herb px-3 py-1 text-xs font-bold text-paper"
            >
              Reload
            </button>
          </span>
        ),
        { id: "sw-update", duration: Infinity },
      );
    };

    void navigator.serviceWorker
      // Bypass the HTTP cache for the worker script so a deploy is noticed on
      // the next visit instead of after the old worker ages out.
      .register("/sw.js", { updateViaCache: "none" })
      .then((registration) => {
        if (registration.waiting) offerUpdate(registration);
        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              hadController = true;
              offerUpdate(registration);
            }
          });
        });
      })
      .catch(() => {
        // Offline support is a bonus, never a blocker.
      });

    return () => {
      stopped = true;
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);
  return null;
}
