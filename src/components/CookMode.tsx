"use client";

import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { ChefHat, ChevronLeft, ChevronRight, X } from "lucide-react";
import { MEAL_SLOTS, type MealPlanResult } from "@/lib/types";
import { addLeftover, deductPantry } from "@/lib/pantry";

type WakeLockLike = { release: () => Promise<void> };

/** One screen per meal, big type, and the screen kept awake while cooking. */
export default function CookMode({
  plan,
  onClose,
}: {
  plan: MealPlanResult;
  onClose: () => void;
}) {
  const steps = useMemo(
    () =>
      plan.mealPlan.flatMap((day) =>
        MEAL_SLOTS.map((slot) => ({ day: day.day, slot, meal: day.meals[slot] })).filter(
          (s) => Boolean(s.meal?.name),
        ),
      ),
    [plan],
  );
  const [at, setAt] = useState(0);
  const [deducting, setDeducting] = useState(false);
  const [keeping, setKeeping] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let lock: WakeLockLike | null = null;
    const wake = (navigator as Navigator & {
      wakeLock?: { request: (type: "screen") => Promise<WakeLockLike> };
    }).wakeLock;
    if (wake) {
      void wake
        .request("screen")
        .then((l) => {
          if (!controller.signal.aborted) lock = l;
          else void l.release();
        })
        .catch(() => undefined);
    }
    return () => {
      controller.abort();
      void lock?.release().catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") setAt((i) => Math.min(steps.length - 1, i + 1));
      if (e.key === "ArrowLeft") setAt((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, steps.length]);

  const current = steps[at];
  if (!current) return null;

  const cookedThis = async () => {
    const names = [
      ...new Set(
        plan.mealPlan.flatMap((day) =>
          MEAL_SLOTS.flatMap((slot) => day.meals[slot]?.usedAvailableIngredients ?? []),
        ),
      ),
    ];
    if (names.length === 0) {
      toast.error("This plan does not list pantry ingredients to deduct.");
      return;
    }
    setDeducting(true);
    try {
      const removed = await deductPantry(names);
      toast.success(
        removed === 0
          ? "Nothing on the shelf matched, so nothing was deducted."
          : `Deducted ${removed} ${removed === 1 ? "item" : "items"} from the pantry.`,
      );
    } catch {
      toast.error("Could not update the pantry.");
    } finally {
      setDeducting(false);
    }
  };

  const keepLeftover = async () => {
    setKeeping(true);
    try {
      await addLeftover(current.meal.name);
      toast.success(`Saved a portion of ${current.meal.name}. Use it within 3 days.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the leftover.");
    } finally {
      setKeeping(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cook mode"
      className="fixed inset-0 z-[60] flex flex-col bg-paper"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <p className="text-sm font-bold">
          Cook mode · {at + 1}/{steps.length}
        </p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close cook mode"
          className="flex size-10 items-center justify-center rounded-full text-mute active:bg-paper-deep"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-8 sm:px-8">
        <div className="mx-auto max-w-2xl">
          <p className="text-sm font-bold tracking-wide text-sun-deep uppercase">
            Day {current.day} · {current.slot}
          </p>
          <h1 className="mt-2 font-display text-4xl leading-tight font-semibold sm:text-5xl">
            {current.meal.name}
          </h1>
          {current.meal.description && (
            <p className="mt-4 text-xl leading-relaxed">{current.meal.description}</p>
          )}
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-bold text-sun-deep">
            <span>
              {plan.request.servings} {plan.request.servings === 1 ? "serving" : "servings"}
            </span>
            {current.meal.prepMinutes > 0 && <span>{current.meal.prepMinutes} min</span>}
            {current.meal.calories > 0 && (
              <span>~{current.meal.calories} kcal per serving · estimate</span>
            )}
          </div>
          {current.meal.usedAvailableIngredients.length > 0 && (
            <div className="mt-6">
              <h2 className="text-sm font-bold">From your pantry</h2>
              <ul className="mt-2 flex flex-wrap gap-2">
                {current.meal.usedAvailableIngredients.map((ing) => (
                  <li
                    key={ing}
                    className="rounded-full bg-paper-deep px-3 py-1 text-base font-bold"
                  >
                    {ing}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(current.meal.ingredients?.length ?? 0) > 0 && (
            <section className="mt-7" aria-label="Ingredients">
              <h2 className="font-display text-2xl font-semibold">Ingredients</h2>
              <ul className="mt-3 space-y-2 text-lg leading-relaxed">
                {current.meal.ingredients.map((ingredient) => (
                  <li key={ingredient} className="flex gap-3 border-b border-line pb-2 last:border-0">
                    <span aria-hidden="true" className="text-mute">
                      ·
                    </span>
                    <span>{ingredient}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {(current.meal.steps?.length ?? 0) > 0 && (
            <section className="mt-7" aria-label="Method">
              <h2 className="font-display text-2xl font-semibold">Method</h2>
              <ol className="mt-3 list-decimal space-y-3 pl-6 text-lg leading-relaxed">
                {current.meal.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </section>
          )}
          <p className="mt-8 text-sm text-mute">
            AI-generated plan. Read the full recipe before cooking and taste as you go.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void cookedThis()}
              disabled={deducting}
              className="inline-flex min-h-12 items-center gap-2 rounded-full bg-herb px-6 text-base font-bold text-paper active:opacity-70 disabled:opacity-60"
            >
              <ChefHat className="size-5" aria-hidden="true" />
              {deducting ? "Updating pantry..." : "I cooked this · deduct from pantry"}
            </button>
            <button
              type="button"
              onClick={() => void keepLeftover()}
              disabled={keeping}
              className="inline-flex min-h-12 items-center gap-2 rounded-full border border-line bg-card px-5 text-base font-bold active:opacity-70 disabled:opacity-60"
            >
              {keeping ? "Saving..." : "Keep a leftover portion"}
            </button>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3">
        <button
          type="button"
          onClick={() => setAt((i) => Math.max(0, i - 1))}
          disabled={at === 0}
          className="inline-flex min-h-11 items-center gap-1 rounded-full px-4 text-sm font-bold text-mute active:bg-paper-deep disabled:opacity-40"
        >
          <ChevronLeft className="size-4" aria-hidden="true" />
          Back
        </button>
        <div className="flex gap-1" aria-hidden="true">
          {steps.map((s, i) => (
            <span
              key={`${s.day}-${s.slot}`}
              className={`size-1.5 rounded-full ${i === at ? "bg-herb" : "bg-line"}`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => setAt((i) => Math.min(steps.length - 1, i + 1))}
          disabled={at === steps.length - 1}
          className="inline-flex min-h-11 items-center gap-1 rounded-full px-4 text-sm font-bold text-herb active:bg-paper-deep disabled:opacity-40"
        >
          Next step
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
