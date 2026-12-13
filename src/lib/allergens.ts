/**
 * A small safety net for the cook's avoid list. It never claims a dish is
 * safe: it only finds dishes whose name, description or ingredient lines
 * mention something the cook asked to avoid, so the warning can be shown.
 */
import { normalizeName } from "./prices";
import type { MealPlanResult } from "./types";

export interface AvoidHit {
  /** The avoid item, normalized, e.g. "peanut". */
  term: string;
  /** Dish names that mention it. */
  meals: string[];
}

function words(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map(normalizeName)
    .join(" ");
}

export function avoidMatches(
  plan: MealPlanResult,
  avoid: string[],
): AvoidHit[] {
  const terms = [...new Set(avoid.map(words).filter((term) => term.length >= 3))];
  if (terms.length === 0) return [];
  const hits = new Map<string, Set<string>>();
  for (const day of plan.mealPlan ?? []) {
    for (const meal of Object.values(day.meals ?? {})) {
      if (!meal) continue;
      const padded = ` ${words(
        [meal.name, meal.description, ...(meal.ingredients ?? [])].join(" "),
      )} `;
      for (const term of terms) {
        if (!padded.includes(` ${term} `)) continue;
        if (!hits.has(term)) hits.set(term, new Set());
        hits.get(term)!.add(meal.name);
      }
    }
  }
  return [...hits.entries()].map(([term, meals]) => ({
    term,
    meals: [...meals],
  }));
}
