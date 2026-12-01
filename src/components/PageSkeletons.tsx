import Masthead from "./Masthead";

/** One shimmering shape. The shimmer itself lives in globals.css. */
export function Bar({
  className = "",
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return <div aria-hidden="true" className={`pp-skeleton ${className}`} style={style} />;
}

export function Circle({ size = 40 }: { size?: number }) {
  return (
    <div
      aria-hidden="true"
      className="pp-skeleton shrink-0 rounded-full"
      style={{ width: size, height: size }}
    />
  );
}

function SkeletonPage({
  label,
  width,
  children,
}: {
  label: string;
  width: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <Masthead />
      <main id="pp-main" aria-busy="true" className={`mx-auto w-full ${width} px-5 sm:px-8`}>
        <span role="status" className="sr-only">
          {label}
        </span>
        {children}
      </main>
    </>
  );
}

/** Header, stats, actions and progress: the top of the real profile page. */
export function ProfileSkeleton() {
  return (
    <SkeletonPage label="Loading your profile" width="max-w-xl">
      <section className="px-0 pt-3">
        <Bar className="h-4 w-36" />
        <div className="mt-6 flex items-center gap-5">
          <Circle size={80} />
          <div className="grid flex-1 grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex flex-col items-center gap-1.5">
                <Bar className="h-5 w-10" />
                <Bar className="h-3 w-14" />
              </div>
            ))}
          </div>
        </div>
        <div className="mt-4 space-y-2">
          <Bar className="h-4 w-40 max-w-full" />
          <Bar className="h-3 w-64 max-w-full" />
        </div>
        <div className="mt-4 flex items-center gap-2">
          <Bar className="h-9 flex-1" />
          <Bar className="size-9 rounded-lg" />
          <Bar className="size-9 rounded-lg" />
        </div>
        <Bar className="mt-5 h-1 w-full rounded-full" />
        <div className="mt-2 flex justify-between gap-3">
          <Bar className="h-3 w-40" />
          <Bar className="h-3 w-24" />
        </div>
      </section>

      <section className="mt-2 border-t border-line px-0 py-4">
        <Bar className="h-4 w-32" />
        <Bar className="mt-3 h-24 w-full rounded-xl" />
      </section>

      <section className="mt-2 border-t border-line px-0 py-4">
        <Bar className="h-4 w-32" />
        <div className="mt-3 grid grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => (
            <Bar key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      </section>

      <section className="mt-2 border-t border-line px-0 py-4">
        <Bar className="h-4 w-20" />
        <div className="mt-3 grid grid-cols-3 gap-0.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <Bar key={i} className="aspect-square rounded-none" />
          ))}
        </div>
      </section>

      <section className="mt-2 border-t border-line px-0 py-4">
        <Bar className="h-4 w-20" />
        <div className="mt-3 grid grid-cols-3 gap-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Bar key={i} className="aspect-square rounded-xl" />
          ))}
        </div>
      </section>
    </SkeletonPage>
  );
}

/** Title, add form, quick chips and shelf rows. */
export function PantrySkeleton() {
  return (
    <SkeletonPage label="Opening the pantry shelf" width="max-w-3xl">
      <section className="pt-6 pb-4">
        <Bar className="h-8 w-56 max-w-full" />
        <Bar className="mt-2 h-3 w-full max-w-xl" />
        <Bar className="mt-1.5 h-3 w-2/3" />
      </section>

      <div className="border-y border-line py-4">
        <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr_1fr_auto]">
          {[0, 1, 2].map((i) => (
            <div key={i}>
              <Bar className="h-3 w-16" />
              <Bar className="mt-2 h-11 w-full rounded-md" />
            </div>
          ))}
          <Bar className="mt-5 h-11 w-24 rounded-full" />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Bar className="h-3 w-14" />
          {Array.from({ length: 6 }).map((_, i) => (
            <Bar key={i} className="h-7 w-16 rounded-full" />
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Bar className="h-11 w-44 rounded-full" />
        <Bar className="h-11 w-36 rounded-full" />
        <Bar className="h-11 w-32 rounded-full" />
      </div>

      <div className="mt-4">
        <Bar className="h-3 w-20" />
        <ListRowsSkeleton rows={5} />
      </div>
    </SkeletonPage>
  );
}

/** Title, actions, filter chips and recipe rows. */
export function RecipesSkeleton() {
  return (
    <SkeletonPage label="Leafing through your recipes" width="max-w-3xl">
      <section className="pt-6 pb-4 sm:flex sm:items-end sm:justify-between sm:gap-6">
        <div className="min-w-0">
          <Bar className="h-8 w-44 max-w-full" />
          <Bar className="mt-2 h-3 w-full max-w-xl" />
          <Bar className="mt-1.5 h-3 w-1/2" />
        </div>
        <div className="mt-4 flex shrink-0 gap-2 sm:mt-0">
          <Bar className="h-11 w-36 rounded-full" />
          <Bar className="h-11 w-32 rounded-full" />
        </div>
      </section>

      <div className="mb-6 flex gap-2">
        <Bar className="h-9 w-16 rounded-full" />
        <Bar className="h-9 w-32 rounded-full" />
      </div>

      <ListRowsSkeleton rows={4} circle />
    </SkeletonPage>
  );
}

/** Title, stat chips, search and plan rows. */
export function SavedSkeleton() {
  return (
    <SkeletonPage label="Loading your kitchen" width="max-w-2xl">
      <section className="pt-6 pb-4">
        <Bar className="h-8 w-52 max-w-full" />
        <Bar className="mt-2 h-3 w-full max-w-xl" />
        <Bar className="mt-1.5 h-3 w-2/3" />
        <div className="mt-4 flex flex-wrap gap-2">
          <Bar className="h-7 w-36 rounded-full" />
          <Bar className="h-7 w-40 rounded-full" />
          <Bar className="h-7 w-32 rounded-full" />
        </div>
      </section>
      <Bar className="mb-4 h-11 w-full rounded-md" />
      <ListRowsSkeleton rows={4} />
      <div className="mt-6 border-t border-line pt-4">
        <Bar className="h-5 w-24" />
        <ListRowsSkeleton rows={3} circle />
      </div>
    </SkeletonPage>
  );
}

/** Title, search, filters, top cooks and board rows. */
export function CommunitySkeleton() {
  return (
    <SkeletonPage label="Loading the community board" width="max-w-xl">
      <section className="flex items-end justify-between gap-3 pt-5">
        <div className="min-w-0">
          <Bar className="h-8 w-40 max-w-full" />
          <Bar className="mt-2 h-3 w-56 max-w-full" />
        </div>
        <div className="flex gap-2">
          <Bar className="h-8 w-20 rounded-full" />
          <Bar className="h-8 w-20 rounded-full" />
        </div>
      </section>

      <Bar className="mt-4 h-11 w-full rounded-md" />

      <div className="mt-3 flex gap-1.5 overflow-hidden">
        {Array.from({ length: 5 }).map((_, i) => (
          <Bar key={i} className="h-7 w-20 shrink-0 rounded-full" />
        ))}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Bar className="h-9 w-52 rounded-full" />
        <Bar className="h-9 w-56 rounded-full" />
      </div>

      <section className="mt-5 border-t border-line pt-4">
        <Bar className="h-4 w-28" />
        <div className="mt-3 flex gap-4 overflow-hidden">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex w-16 shrink-0 flex-col items-center gap-1.5">
              <Circle size={44} />
              <Bar className="h-2.5 w-14" />
            </div>
          ))}
        </div>
      </section>

      <ListRowsSkeleton rows={3} circle />
    </SkeletonPage>
  );
}

/** Title, plan picker, progress and tick rows. */
export function GroceriesSkeleton() {
  return (
    <SkeletonPage label="Grabbing your grocery lists" width="max-w-3xl">
      <section className="py-8">
        <Bar className="h-8 w-40 max-w-full" />
        <Bar className="mt-2 h-3 w-full max-w-xl" />
        <Bar className="mt-1.5 h-3 w-2/3" />
      </section>
      <div>
        <Bar className="h-3 w-14" />
        <Bar className="mt-2 h-11 w-full max-w-md rounded-md" />
        <Bar className="mt-4 h-3 w-64 max-w-full" />
        <Bar className="mt-2 h-2 w-full rounded-full" />
        <ListRowsSkeleton rows={4} circle />
        <div className="mt-5 flex flex-wrap gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Bar key={i} className="h-11 w-36 rounded-md" />
          ))}
        </div>
      </div>
    </SkeletonPage>
  );
}

/** Back link, title and the stacked settings sections. */
export function SettingsSkeleton() {
  return (
    <SkeletonPage label="Opening the settings drawer" width="max-w-2xl">
      <section className="pt-6 pb-4">
        <Bar className="h-4 w-40" />
        <Bar className="mt-5 h-8 w-56 max-w-full" />
        <Bar className="mt-2 h-3 w-64 max-w-full" />
      </section>
      {Array.from({ length: 5 }).map((_, section) => (
        <section key={section} className="border-t border-line py-5">
          <Bar className="h-4 w-40" />
          <Bar className="mt-2 h-3 w-full max-w-md" />
          <div className="mt-3 flex gap-2">
            <Bar className="h-11 flex-1 rounded-md" />
            <Bar className="h-11 w-24 rounded-full" />
          </div>
        </section>
      ))}
    </SkeletonPage>
  );
}

/** Rows of content for a page that is already open and fetching more. */
export function ListRowsSkeleton({
  rows = 4,
  circle = false,
}: {
  rows?: number;
  circle?: boolean;
}) {
  return (
    <ul aria-hidden="true" className="mt-2 divide-y divide-line border-t border-line">
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="flex items-center gap-3 py-3">
          {circle && <Circle size={40} />}
          <div className="min-w-0 flex-1 space-y-2">
            <Bar className={`h-4 ${i % 2 === 0 ? "w-1/2" : "w-2/5"}`} />
            <Bar className="h-3 w-4/5" />
          </div>
          <Bar className="h-7 w-14 shrink-0 rounded-full" />
        </li>
      ))}
    </ul>
  );
}

/** The profile board grid while shared posts load. */
export function BoardsGridSkeleton() {
  return (
    <div aria-hidden="true" className="mt-2 grid grid-cols-3 gap-0.5 bg-line">
      {Array.from({ length: 6 }).map((_, i) => (
        <Bar key={i} className="aspect-square rounded-none" />
      ))}
    </div>
  );
}

/** The six-week spend chart while saved plans load. */
export function ChartSkeleton() {
  return (
    <div aria-hidden="true" className="mt-4">
      <div className="flex items-end gap-2">
        {[42, 68, 30, 84, 54, 72].map((height, i) => (
          <div key={i} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <Bar className="h-2.5 w-10" />
            <div className="flex h-20 w-full items-end rounded-md bg-paper-deep">
              <Bar
                className="w-full rounded-md"
                style={{ height: `${height}%` }}
              />
            </div>
            <Bar className="h-2.5 w-8" />
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-baseline justify-between border-t border-line pt-3">
        <Bar className="h-3 w-32" />
        <Bar className="h-6 w-20" />
      </div>
    </div>
  );
}
