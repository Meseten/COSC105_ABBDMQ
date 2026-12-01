"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

export default function OfflinePage() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    setOnline(navigator.onLine);
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  return (
    <main id="pp-main" className="mx-auto max-w-md px-5 py-20 text-center">
      <p className="font-display text-5xl font-semibold text-herb">coci</p>
      <h1 className="mt-6 font-display text-3xl font-semibold">
        {online ? "Back online" : "The stove is still warm"}
      </h1>
      <p className="mt-2 text-sm text-mute">
        {online
          ? "The connection is back. Reload to pick up where you left off."
          : "You are offline. Saved plans and the kitchen screens on this device still open; new plans and the community board need a connection."}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link
          href="/saved"
          className="inline-flex min-h-11 items-center rounded-sm bg-herb px-5 py-3 text-sm font-bold text-paper"
        >
          Open my kitchen
        </Link>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-11 rounded-sm border border-line px-5 py-3 text-sm font-bold text-mute"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
