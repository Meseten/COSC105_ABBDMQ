"use client";

import { useEffect, useRef } from "react";

type TurnstileApi = {
  render: (
    element: HTMLElement,
    options: {
      sitekey: string;
      theme?: "auto" | "light" | "dark";
      callback: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    },
  ) => string;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let scriptPromise: Promise<void> | null = null;

function loadTurnstile(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load the human check."));
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/**
 * Only renders when NEXT_PUBLIC_TURNSTILE_SITE_KEY is set. The matching secret
 * lives in Supabase Auth, which verifies the token server-side.
 */
export default function Turnstile({
  siteKey,
  onToken,
}: {
  siteKey: string;
  onToken: (token: string) => void;
}) {
  const mount = useRef<HTMLDivElement | null>(null);
  const callbackRef = useRef(onToken);

  useEffect(() => {
    callbackRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    let alive = true;
    let widgetId: string | null = null;
    void loadTurnstile()
      .then(() => {
        if (!alive || !mount.current || !window.turnstile) return;
        widgetId = window.turnstile.render(mount.current, {
          sitekey: siteKey,
          theme: "auto",
          callback: (token) => {
            if (alive) callbackRef.current(token);
          },
          "expired-callback": () => {
            if (alive) callbackRef.current("");
          },
          "error-callback": () => {
            if (alive) callbackRef.current("");
          },
        });
      })
      .catch(() => {
        if (alive) onToken("");
      });
    return () => {
      alive = false;
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
    };
  }, [siteKey, onToken]);

  return <div ref={mount} className="min-h-[65px]" aria-label="Human check" />;
}
