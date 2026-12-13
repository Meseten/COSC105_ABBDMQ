"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { daysUntil, loadPantry } from "@/lib/pantry";
import { getSignedInUserId } from "@/lib/plans";

const HIDE_KEY = "pantrypal.expiry.hide";
const ONE_DAY = 86_400_000;

/** A quiet reminder on every page when pantry food is close to its use-by date. */
export default function ExpiryNudge() {
  const [soon, setSoon] = useState<{ name: string; left: number }[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    void getSignedInUserId().then(async (uid) => {
      if (!alive || !uid) {
        if (alive) setReady(true);
        return;
      }
      let hiddenUntil = 0;
      try {
        hiddenUntil = Number(window.localStorage.getItem(HIDE_KEY) ?? 0);
      } catch {
        // Storage blocked; the nudge simply shows each visit.
      }
      if (hiddenUntil > Date.now()) {
        if (alive) setReady(true);
        return;
      }
      try {
        const items = await loadPantry();
        const rows = items
          .map((item) => ({ name: item.name, left: daysUntil(item.expiresOn) }))
          .filter((row): row is { name: string; left: number } => row.left !== null && row.left <= 3)
          .sort((a, b) => a.left - b.left)
          .slice(0, 4);
        if (alive) setSoon(rows);
      } catch {
        if (alive) setSoon([]);
      } finally {
        if (alive) setReady(true);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  if (!ready || soon.length === 0) return null;

  const hide = () => {
    try {
      window.localStorage.setItem(HIDE_KEY, String(Date.now() + ONE_DAY));
    } catch {
      // Storage blocked; it still hides for this visit.
    }
    setSoon([]);
  };

  return (
    <div className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 mx-auto max-w-md rounded-sm border border-sun bg-card px-4 py-3 shadow-lg lg:bottom-4">
      <p className="text-sm font-bold">
        Use soon:{" "}
        {soon
          .map((row) =>
            row.left < 0
              ? `${row.name} (past its date)`
              : row.left === 0
                ? `${row.name} (today)`
                : `${row.name} (${row.left}d)`,
          )
          .join(", ")}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Link
          href="/pantry"
          className="inline-flex min-h-11 items-center rounded-full bg-sun px-4 text-sm font-bold text-ink"
        >
          Open the pantry
        </Link>
        <button
          type="button"
          onClick={hide}
          className="min-h-11 rounded-full border border-line px-4 text-sm font-bold text-mute"
        >
          Hide for today
        </button>
      </div>
    </div>
  );
}
