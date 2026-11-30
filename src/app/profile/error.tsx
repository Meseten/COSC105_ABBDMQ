"use client";

import RouteError from "@/components/RouteError";

export default function ProfileError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return <RouteError error={error} reset={reset} backHref="/profile" backLabel="Back to my profile" />;
}
