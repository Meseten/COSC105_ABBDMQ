"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISSED = "coci.install.dismissed";

/** The small shelf that appears only when the browser offers an install. */
export default function InstallPrompt() {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.matchMedia("(display-mode: standalone)").matches) return;
    try {
      if (window.localStorage.getItem(DISMISSED) === "1") return;
    } catch {
      // storage blocked; still safe to show the prompt
    }

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
      setVisible(true);
    };
    const onInstalled = () => {
      setVisible(false);
      setEvent(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const dismiss = () => {
    setVisible(false);
    try {
      window.localStorage.setItem(DISMISSED, "1");
    } catch {
      // one visit without a saved dismissal is fine
    }
  };

  const install = async () => {
    if (!event) return;
    await event.prompt();
    const choice = await event.userChoice.catch(() => null);
    if (choice?.outcome === "accepted") {
      setVisible(false);
      setEvent(null);
    } else {
      dismiss();
    }
  };

  if (!visible || !event) return null;

  return (
    <div className="app-chrome no-print fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-sm rounded-2xl border border-line bg-card p-3 shadow-xl sm:bottom-5">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-paper-deep text-herb">
          <Download className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">Keep coci on your home screen</p>
          <p className="mt-0.5 text-xs text-mute">
            Opens like an app and keeps saved plans readable offline.
          </p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => void install()}
              className="min-h-9 rounded-full bg-herb px-4 text-xs font-bold text-paper active:opacity-70"
            >
              Install
            </button>
            <button
              type="button"
              onClick={dismiss}
              className="min-h-9 rounded-full px-3 text-xs font-bold text-mute active:bg-paper-deep"
            >
              Not now
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss the install prompt"
          className="-mt-1 -mr-1 flex size-8 items-center justify-center rounded-full text-mute active:bg-paper-deep"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
