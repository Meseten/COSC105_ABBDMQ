"use client";

import RouteError from "@/components/RouteError";

export default function SavedError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <RouteError error={error} reset={reset} backHref="/saved" backLabel="Back to my kitchen" />
  );
}
