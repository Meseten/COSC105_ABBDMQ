"use client";

import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { MEAL_SLOTS, pesos, type MealPlanResult, type MealSlot } from "@/lib/types";
import { estimatePantryUsed } from "@/lib/prices";
import { avoidMatches } from "@/lib/allergens";

function fmtDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-PH", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

function statusTone(status: string): string {
  const s = status.toLowerCase();
  if (s.includes("under")) return "text-herb";
  if (s.includes("over")) return "text-brake";
  return "text-sun-deep";
}

type SwapSpot = { day: number; slot: MealSlot; name: string };

export default function PlanView({
  plan,
  onSwap,
  onEditMeal,
}: {
  plan: MealPlanResult;
  onSwap?: (
    a: { day: number; slot: MealSlot },
    b: { day: number; slot: MealSlot },
  ) => Promise<void>;
  onEditMeal?: (
    day: number,
    slot: MealSlot,
    patch: { name: string; description: string },
  ) => Promise<void>;
}) {
  const [openDay, setOpenDay] = useState(0);
  const [bought, setBought] = useState<Set<number>>(new Set());
  const [swapPick, setSwapPick] = useState<SwapSpot | null>(null);
  const [swapping, setSwapping] = useState(false);
  const [editSpot, setEditSpot] = useState<SwapSpot | null>(null);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [savingMeal, setSavingMeal] = useState(false);

  const beginMealEdit = (spot: SwapSpot, description: string) => {
    setEditSpot(spot);
    setEditName(spot.name);
    setEditDescription(description);
  };

  const saveMeal = async (day: number, slot: MealSlot) => {
    if (!onEditMeal) return;
    setSavingMeal(true);
    try {
      await onEditMeal(day, slot, {
        name: editName,
        description: editDescription,
      });
      setEditSpot(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save that meal.");
    } finally {
      setSavingMeal(false);
    }
  };
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const tapSwap = async (spot: SwapSpot) => {
    if (!onSwap) return;
    if (!swapPick) {
      setSwapPick(spot);
      return;
    }
    if (swapPick.day === spot.day && swapPick.slot === spot.slot) {
      setSwapPick(null);
      return;
    }
    setSwapping(true);
    try {
      await onSwap(
        { day: swapPick.day, slot: swapPick.slot },
        { day: spot.day, slot: spot.slot },
      );
      setSwapPick(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not swap those meals.");
    } finally {
      setSwapping(false);
    }
  };

  const toggleBought = (index: number) => {
    setBought((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const onTabKeys = (event: React.KeyboardEvent, index: number) => {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const delta = event.key === "ArrowRight" ? 1 : -1;
      const next = (index + delta + plan.mealPlan.length) % plan.mealPlan.length;
      setOpenDay(next);
      tabRefs.current[next]?.focus();
    }
  };

  const line = [
    `${plan.request.servings} ${plan.request.servings === 1 ? "person" : "people"}`,
    `${plan.mealPlan.length} ${plan.mealPlan.length === 1 ? "day" : "days"}`,
    "Breakfast · Lunch · Dinner",
  ];
  if (plan.request.diet) line.push(plan.request.diet);
  if (plan.request.cuisine) line.push(`${plan.request.cuisine} dishes`);

  const remaining = plan.shoppingList.reduce(
    (acc, item, i) => (bought.has(i) ? acc : acc + item.estimatedCost),
    0,
  );
  const pantryUsed = estimatePantryUsed(plan);
  const nothingToBuy = plan.shoppingList.length === 0;
  const avoidHits = avoidMatches(plan, plan.request.avoid ?? []);
  const avoidTerms = [...new Set(avoidHits.map((hit) => hit.term))].join(", ");
  const avoidMeals = [...new Set(avoidHits.flatMap((hit) => hit.meals))].join(", ");

  const copyList = async () => {
    const text = plan.shoppingList
      .map((it) => `- ${it.itemName}${it.quantity ? ` (${it.quantity})` : ""}`)
      .join("\n");
    try {
      await navigator.clipboard.writeText(`Shopping list\n${text}`);
    } catch {
      // Clipboard blocked; the list stays visible below.
    }
  };

  return (
    <article className="index-card p-5 pt-8 sm:p-7 sm:pt-10" aria-label="Your meal plan">
      <h3 className="font-display text-3xl font-semibold text-herb sm:text-4xl">
        Your {plan.mealPlan.length === 1 ? "day" : `${plan.mealPlan.length}-day`} plan
      </h3>
      <p className="mt-1 text-sm text-mute">
        {line.join(" · ")} · {fmtDate(plan.generatedAt)}
      </p>

      {avoidHits.length > 0 && (
        <div
          role="alert"
          className="mt-6 rounded-sm border-l-4 border-brake bg-paper-deep px-4 py-3"
        >
          <p className="text-sm font-bold">Check before you cook</p>
          <p className="mt-1 text-xs text-mute">
            Your avoid list mentions {avoidTerms}. These dishes mention it too:{" "}
            {avoidMeals}. coci cannot check labels or cross-contact, so read the
            ingredients and ask when you are not sure.
          </p>
        </div>
      )}

      <div
        role="tablist"
        aria-label="Days"
        className="mt-8 flex gap-2 overflow-x-auto pb-3"
      >
        {plan.mealPlan.map((day, i) => (
          <button
            key={i}
            ref={(el) => {
              tabRefs.current[i] = el;
            }}
            role="tab"
            id={`day-tab-${i}`}
            aria-selected={openDay === i}
            aria-controls={`day-panel-${i}`}
            tabIndex={openDay === i ? 0 : -1}
            onClick={() => setOpenDay(i)}
            onKeyDown={(e) => onTabKeys(e, i)}
            className={`-mb-px min-h-11 shrink-0 rounded-t-md border border-b-0 px-4 py-2.5 font-display text-base font-semibold transition-colors ${
              openDay === i
                ? "border-line bg-card text-herb"
                : "border-transparent bg-paper-deep text-mute hover:text-ink"
            }`}
          >
            Day {day.day}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id={`day-panel-${openDay}`}
        aria-labelledby={`day-tab-${openDay}`}
        className="rounded-b-md border border-line bg-card p-4 sm:p-5"
      >
        {onSwap && (
          <p className="mb-4 text-xs text-mute" aria-live="polite">
            {swapPick
              ? `Swap “${swapPick.name}” with another meal. Tap it again to cancel.`
              : "Tap Swap on two meals to trade their days."}
          </p>
        )}
        {onEditMeal && (
          <p className="mb-4 text-xs text-mute">
            Group editing is on. If another cook saves first, your edit stops and the board reloads.
          </p>
        )}
        <ul className="flex flex-col gap-5">
          {MEAL_SLOTS.map((slot) => {
            const meal = plan.mealPlan[openDay]?.meals?.[slot];
            if (!meal) return null;
            const picked =
              swapPick?.day === plan.mealPlan[openDay]?.day && swapPick?.slot === slot;
            return (
              <li
                key={slot}
                className={`border-b border-line pb-5 last:border-0 last:pb-0 ${
                  picked ? "rounded-sm bg-sun/10 px-2 ring-1 ring-sun" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-sun-deep first-letter:uppercase">{slot}</p>
                  <span className="flex shrink-0 gap-1">
                    {onEditMeal && (
                      <button
                        type="button"
                        onClick={() =>
                          beginMealEdit(
                            {
                              day: plan.mealPlan[openDay].day,
                              slot,
                              name: meal.name,
                            },
                            meal.description,
                          )
                        }
                        className="min-h-11 rounded-full bg-paper-deep px-4 text-xs font-bold text-mute transition-colors active:opacity-70 hover:text-herb"
                      >
                        Edit
                      </button>
                    )}
                    {onSwap && (
                      <button
                        type="button"
                        aria-pressed={picked}
                        disabled={swapping}
                        onClick={() =>
                          void tapSwap({
                            day: plan.mealPlan[openDay].day,
                            slot,
                            name: meal.name,
                          })
                        }
                        className={`min-h-11 rounded-full px-4 text-xs font-bold transition-colors active:opacity-70 disabled:opacity-50 ${
                          picked
                            ? "bg-sun text-ink"
                            : "bg-paper-deep text-mute hover:text-herb"
                        }`}
                      >
                        {picked ? "Picked" : "Swap"}
                      </button>
                    )}
                  </span>
                </div>
                {editSpot?.day === plan.mealPlan[openDay].day && editSpot?.slot === slot ? (
                  <form
                    className="mt-2 flex flex-col gap-2 rounded-sm bg-paper-deep p-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void saveMeal(plan.mealPlan[openDay].day, slot);
                    }}
                  >
                    <label className="text-xs font-bold">
                      Meal name
                      <input
                        value={editName}
                        maxLength={80}
                        onChange={(e) => setEditName(e.target.value)}
                        className="mt-1 h-11 w-full px-3 text-base font-normal"
                      />
                    </label>
                    <label className="text-xs font-bold">
                      Short description
                      <textarea
                        value={editDescription}
                        maxLength={500}
                        rows={2}
                        onChange={(e) => setEditDescription(e.target.value)}
                        className="mt-1 w-full px-3 py-2 text-base font-normal"
                      />
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={savingMeal}
                        className="min-h-11 rounded-full bg-herb px-4 text-sm font-bold text-paper disabled:opacity-60"
                      >
                        {savingMeal ? "Saving..." : "Save meal"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditSpot(null)}
                        className="min-h-11 rounded-full bg-card px-4 text-sm font-bold"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <h4 className="mt-1 font-display text-xl font-semibold">{meal.name}</h4>
                    {meal.description && (
                      <p className="mt-1 text-base text-mute">{meal.description}</p>
                    )}
                  </>
                )}
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-bold text-sun-deep">
                  <span>
                    {plan.request.servings} {plan.request.servings === 1 ? "serving" : "servings"}
                  </span>
                  {meal.prepMinutes > 0 && <span>{meal.prepMinutes} min</span>}
                  {meal.calories > 0 && <span>~{meal.calories} kcal per serving · estimate</span>}
                </div>
                {meal.usedAvailableIngredients.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold tracking-wide text-mute uppercase">
                      From your pantry
                    </span>
                    {meal.usedAvailableIngredients.map((ing) => (
                      <span
                        key={ing}
                        className="rounded bg-paper-deep px-2 py-0.5 text-xs font-bold"
                      >
                        {ing}
                      </span>
                    ))}
                  </div>
                )}
                {((meal.ingredients?.length ?? 0) > 0 || (meal.steps?.length ?? 0) > 0) && (
                  <div className="mt-3 grid gap-4 rounded-sm bg-paper-deep p-3 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] sm:p-4">
                    {(meal.ingredients?.length ?? 0) > 0 && (
                      <section aria-label={`${meal.name} ingredients`}>
                        <h5 className="text-[11px] font-bold tracking-wide text-sun-deep uppercase">
                          Ingredients
                        </h5>
                        <ul className="mt-1.5 space-y-1 text-sm leading-relaxed">
                          {meal.ingredients.map((ingredient) => (
                            <li key={ingredient} className="flex gap-2">
                              <span aria-hidden="true" className="text-mute">
                                ·
                              </span>
                              <span>{ingredient}</span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}
                    {(meal.steps?.length ?? 0) > 0 && (
                      <section aria-label={`${meal.name} method`}>
                        <h5 className="text-[11px] font-bold tracking-wide text-sun-deep uppercase">
                          Method
                        </h5>
                        <ol className="mt-1.5 list-decimal space-y-1.5 pl-4 text-sm leading-relaxed">
                          {meal.steps.map((step) => (
                            <li key={step}>{step}</li>
                          ))}
                        </ol>
                      </section>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="mt-8">
        <div className="flex items-end justify-between gap-3">
          <h3 className="font-display text-2xl font-semibold">Shopping list</h3>
          <p className="text-sm text-mute" aria-live="polite">
            {nothingToBuy
              ? "nothing to buy"
              : `${bought.size}/${plan.shoppingList.length} items crossed off`}
          </p>
        </div>
        <p className="mt-1 text-sm text-mute">
          {nothingToBuy
            ? "This plan runs on what you already have, so the market list is empty. You can still add a line in Groceries."
            : "Estimated market prices, not a quotation. Cross items off as they land in the basket."}
        </p>
        {nothingToBuy && (
          <div className="mt-4 rounded-sm border-l-4 border-herb bg-paper-deep px-4 py-3">
            <p className="text-sm font-bold">No shopping needed</p>
            <p className="mt-1 text-xs text-mute">
              The estimated value of the pantry stock this plan cooks is about{" "}
              {pesos(pantryUsed)}.
            </p>
          </div>
        )}
        <ul className="mt-4 grid gap-x-8 gap-y-1 sm:grid-cols-2">
          {plan.shoppingList.map((item, i) => (
            <li key={i}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded px-1 text-base transition-colors hover:bg-paper-deep">
                <input
                  type="checkbox"
                  checked={bought.has(i)}
                  onChange={() => toggleBought(i)}
                  className="size-4 accent-[color:var(--herb)]"
                />
                <span className={bought.has(i) ? "text-mute line-through" : ""}>
                  <span className="font-bold">{item.itemName}</span>
                  {item.quantity && <span className="text-mute"> · {item.quantity}</span>}
                </span>
                <span className="ml-auto text-sm text-mute">{item.estimatedCost > 0 ? pesos(item.estimatedCost) : "n/a"}</span>
              </label>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => void copyList()}
          className="mt-4 min-h-11 rounded-sm border border-line bg-card px-4 py-2 text-sm font-bold transition-colors hover:border-herb hover:text-herb"
        >
          Copy list to clipboard
        </button>
      </div>

            <div className="mt-8 flex flex-wrap items-baseline justify-between gap-2 rounded-sm bg-paper-deep px-4 py-3">
        <div>
          <p className="text-sm text-mute">
            {nothingToBuy ? "Groceries to buy" : "Estimated groceries to buy"}
          </p>
          <p className="font-display text-2xl font-semibold">
            {pesos(plan.financialSummary.totalEstimatedCost)}
          </p>
          {pantryUsed > 0 && (
            <p className="mt-0.5 text-xs text-mute">
              plus about {pesos(pantryUsed)} of pantry stock you already own
            </p>
          )}
        </div>
        <p className={`text-sm font-bold ${statusTone(plan.financialSummary.budgetStatus)}`}>
          {plan.financialSummary.budgetStatus || "Estimate ready"}
        </p>
      </div>
      <p className="mt-2 text-xs text-mute">
        {plan.request.budgetAmount !== null
          ? `Your budget: ${pesos(plan.request.budgetAmount)} · about ${pesos(Math.max(0, plan.request.budgetAmount - remaining))} left after buying everything listed`
          : "No budget set, so this is a plain estimate. Prices are market averages, not a quotation."}
      </p>
    </article>
  );
}
