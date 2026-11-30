"use client";

import RouteError from "@/components/RouteError";

export default function CommunityError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteError
      error={error}
      reset={reset}
      backHref="/community"
      backLabel="Back to the board"
    />
  );
}
