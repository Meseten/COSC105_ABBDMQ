/** Quiet placeholder shown while a route's client data resolves. */
export default function RouteSkeleton({
  label,
  rows = 4,
}: {
  label: string;
  rows?: number;
}) {
  return (
    <main id="pp-main" aria-busy="true" className="mx-auto w-full max-w-2xl px-5 py-6 sm:px-8">
      <span role="status" className="sr-only">
        {label}
      </span>
      <div className="h-9 w-44 max-w-full animate-pulse rounded bg-paper-deep" />
      <div className="mt-2 h-4 w-72 max-w-full animate-pulse rounded bg-paper-deep/70" />
      <div className="mt-6">
        {Array.from({ length: rows }).map((_, index) => (
          <div key={index} className="border-t border-line py-4">
            <div className="h-4 w-1/2 animate-pulse rounded bg-paper-deep" />
            <div className="mt-2 h-3 w-5/6 animate-pulse rounded bg-paper-deep/70" />
            <div className="mt-2 h-3 w-2/3 animate-pulse rounded bg-paper-deep/60" />
          </div>
        ))}
      </div>
    </main>
  );
}
