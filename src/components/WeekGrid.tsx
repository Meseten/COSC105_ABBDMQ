"use client";

import { MEAL_SLOTS, pesos, type MealPlanResult } from "@/lib/types";

/** The same plan, laid out as the week you actually cook. */
export default function WeekGrid({ plan }: { plan: MealPlanResult }) {
  return (
    <article className="index-card p-5" aria-label="The plan as a week">
      <h3 className="font-display text-2xl font-semibold">The week at a glance</h3>
      <p className="mt-1 text-sm text-mute">
        One row per day, one column per plate. Scroll sideways on a phone.
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="py-2 pr-3 font-bold text-mute">
                Day
              </th>
              {MEAL_SLOTS.map((slot) => (
                <th key={slot} scope="col" className="py-2 pr-3 font-bold capitalize text-sun-deep">
                  {slot}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {plan.mealPlan.map((day) => (
              <tr key={day.day} className="border-b border-line last:border-0">
                <th scope="row" className="py-3 pr-3 align-top font-display text-base font-semibold">
                  Day {day.day}
                </th>
                {MEAL_SLOTS.map((slot) => {
                  const meal = day.meals[slot];
                  return (
                    <td key={slot} className="py-3 pr-3 align-top">
                      <p className="font-bold">{meal?.name ?? "n/a"}</p>
                      {meal?.description && (
                        <p className="mt-0.5 text-xs text-mute">{meal.description}</p>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-3">
        <p className="text-sm text-mute">
          {plan.mealPlan.length} {plan.mealPlan.length === 1 ? "day" : "days"} ·{" "}
          {plan.shoppingList.length === 0
            ? "no shopping needed"
            : `${plan.shoppingList.length} items to buy`}
        </p>
        <p className="font-display text-xl font-semibold">
          {pesos(plan.financialSummary.totalEstimatedCost)}
        </p>
      </div>
    </article>
  );
}
