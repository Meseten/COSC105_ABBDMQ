"use client";

import RouteError from "@/components/RouteError";

export default function PantryError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} backHref="/pantry" backLabel="Back to the pantry" />;
}
