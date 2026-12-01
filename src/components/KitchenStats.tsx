"use client";

import { pesos, type SavedPlan } from "@/lib/types";
import { estimatePantryUsed } from "@/lib/prices";

function startOfWeek(d: Date): Date {
  const x = new Date(d);
  const offset = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - offset);
  x.setHours(0, 0, 0, 0);
  return x;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Six weeks of spend and the dinners you keep coming back to. */
export default function KitchenStats({ plans }: { plans: SavedPlan[] | null }) {
  if (plans === null) {
    return (
      <section className="mt-2 border-t border-line px-5 py-4 sm:px-7">
        <h2 className="text-sm font-bold">This week</h2>
        <p className="mt-2 text-sm text-mute">
          <span className="simmer">Counting the receipts...</span>
        </p>
      </section>
    );
  }

  const today = startOfWeek(new Date());
  const buckets = Array.from({ length: 6 }, (_, i) => {
    const start = new Date(today);
    start.setDate(start.getDate() - (5 - i) * 7);
    return { start, total: 0, count: 0 };
  });
  for (const plan of plans) {
    const when = new Date(plan.createdAt);
    if (Number.isNaN(when.getTime())) continue;
    const weeksAgo = Math.floor((today.getTime() - startOfWeek(when).getTime()) / WEEK_MS);
    if (weeksAgo < 0 || weeksAgo > 5) continue;
    const bucket = buckets[5 - weeksAgo];
    bucket.total += plan.plan.financialSummary.totalEstimatedCost;
    bucket.count += 1;
  }
  const max = Math.max(1, ...buckets.map((b) => b.total));
  const spent = buckets.reduce((acc, b) => acc + b.total, 0);
  const pantryUsed = plans.reduce(
    (acc, plan) => acc + estimatePantryUsed(plan.plan),
    0,
  );
  const dinners = new Map<string, number>();
  for (const plan of plans) {
    for (const day of plan.plan.mealPlan) {
      const name = day.meals.dinner?.name?.trim();
      if (!name) continue;
      dinners.set(name, (dinners.get(name) ?? 0) + 1);
    }
  }
  const top = [...dinners.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const label = new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" });

  return (
    <section className="mt-2 border-t border-line px-5 py-4 sm:px-7">
      <h2 className="flex items-baseline justify-between text-sm font-bold">
        This week
        <span className="text-[11px] font-normal text-mute">six weeks back</span>
      </h2>
      <p className="mt-0.5 text-xs text-mute">
        What the saved plans say you still have to buy at the market.
      </p>

      <div className="mt-4 flex items-end gap-2" role="img" aria-label="Spend per week">
        {buckets.map((b) => (
          <div key={b.start.toISOString()} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <span className="text-[10px] font-bold text-mute">
              {b.total > 0 ? pesos(b.total) : ""}
            </span>
            <div className="flex h-20 w-full items-end rounded-md bg-paper-deep">
              <div
                className="w-full rounded-md bg-herb transition-all"
                style={{ height: `${b.total > 0 ? Math.max(6, (b.total / max) * 100) : 2}%` }}
              />
            </div>
            <span className="text-[10px] text-mute">
              {b.start.getMonth() === today.getMonth() && b.start.getDate() === today.getDate()
                ? "now"
                : label.format(b.start)}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-3">
        <p className="text-sm text-mute">Six-week groceries to buy</p>
        <p className="font-display text-xl font-semibold">{pesos(spent)}</p>
      </div>
      {pantryUsed > 0 && (
        <p className="mt-1 text-xs text-mute">
          Plus about {pesos(pantryUsed)} of pantry stock those plans already used,
          which is why some weeks show no grocery spend.
        </p>
      )}
      {spent === 0 && plans.length > 0 && (
        <p className="mt-2 rounded-sm bg-paper-deep px-3 py-2 text-xs text-mute">
          No market spend is recorded for these plans: every shopping list came back
          empty because the pantry covered the dishes.
        </p>
      )}

      {top.length > 0 && (
        <div className="mt-4">
          <h3 className="text-sm font-bold text-sun-deep">Dinners you keep choosing</h3>
          <ul className="mt-1.5 space-y-1">
            {top.map(([name, times]) => (
              <li key={name} className="flex justify-between gap-3 text-sm">
                <span className="truncate">{name}</span>
                <span className="shrink-0 text-xs font-bold text-mute">
                  {times} {times === 1 ? "night" : "nights"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {plans.length === 0 && (
        <p className="mt-3 text-sm text-mute">
          Save a plan and this turns into your own little spending chart.
        </p>
      )}
    </section>
  );
}
