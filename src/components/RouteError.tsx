"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";

/** Route-level fallback: one room fails without taking the whole app down. */
export default function RouteError({
  error,
  reset,
  backHref = "/",
  backLabel = "Back to the planner",
}: {
  error: Error & { digest?: string };
  reset: () => void;
  backHref?: string;
  backLabel?: string;
}) {
  useEffect(() => {
    console.error("[coci] route error", error);
  }, [error]);

  return (
    <main id="pp-main" className="mx-auto w-full max-w-xl px-5 py-16 text-center sm:px-8">
      <p className="text-xs font-bold tracking-wide text-mute uppercase">A small spill</p>
      <h1 className="mt-2 font-display text-3xl font-semibold">
        This page lost the thread
      </h1>
      <p className="mt-2 text-sm text-mute">
        The rest of coci is still here. Try this page again, or head back to the planner.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button
          type="button"
          onClick={reset}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-herb px-5 text-sm font-bold text-paper active:opacity-70"
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          Try again
        </button>
        <Link
          href={backHref}
          className="inline-flex min-h-11 items-center rounded-full bg-paper-deep px-5 text-sm font-bold text-ink-soft active:opacity-70"
        >
          {backLabel}
        </Link>
      </div>
    </main>
  );
}
