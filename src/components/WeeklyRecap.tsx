"use client";

import { Flame, Sparkles, Trophy } from "lucide-react";

function nextSunday(): string {
  const now = new Date();
  const day = now.getDay();
  const add = day === 0 ? 0 : 7 - day;
  const end = new Date(now);
  end.setDate(now.getDate() + add);
  return new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" }).format(end);
}

/** The Sunday note: streaks and xp, without turning the profile into a report. */
export default function WeeklyRecap({
  xp,
  streak,
  plans,
  shared,
}: {
  xp: number;
  streak: number;
  plans: number;
  shared: number;
}) {
  return (
    <section
      aria-label="Weekly recap"
      className="mx-5 mt-4 rounded-xl border border-line bg-card px-4 py-3 sm:mx-7"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-base font-semibold">This week at the stove</h2>
        <span className="text-[10px] font-bold tracking-wide text-sun-deep uppercase">
          week ends {nextSunday()}
        </span>
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div>
          <dd className="flex items-center justify-center gap-1 text-base font-bold">
            <Flame className="size-4 text-brake" aria-hidden="true" />
            {streak}
          </dd>
          <dt className="text-[11px] text-mute">day streak</dt>
        </div>
        <div>
          <dd className="flex items-center justify-center gap-1 text-base font-bold">
            <Sparkles className="size-4 text-sun-deep" aria-hidden="true" />
            {xp}
          </dd>
          <dt className="text-[11px] text-mute">xp earned</dt>
        </div>
        <div>
          <dd className="flex items-center justify-center gap-1 text-base font-bold">
            <Trophy className="size-4 text-herb" aria-hidden="true" />
            {plans}
          </dd>
          <dt className="text-[11px] text-mute">plans kept</dt>
        </div>
      </dl>
      <p className="mt-3 text-xs text-mute">
        {shared > 0
          ? `${shared} ${shared === 1 ? "board" : "boards"} shared with the community. Keep the streak alive with one plan this week.`
          : "Share one board this week and your comares can cook it too."}
      </p>
    </section>
  );
}
