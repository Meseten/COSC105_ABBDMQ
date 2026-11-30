"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

export default function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      className="no-print pointer-events-none fixed inset-x-0 bottom-[calc(4.65rem+env(safe-area-inset-bottom))] z-50 flex justify-center px-4 lg:bottom-4"
    >
      <p className="flex items-center gap-2 rounded-full border border-line bg-card px-3.5 py-2 text-xs font-bold text-mute shadow-lg">
        <WifiOff className="size-3.5" aria-hidden="true" />
        You are offline. Saved plans still open.
      </p>
    </div>
  );
}
