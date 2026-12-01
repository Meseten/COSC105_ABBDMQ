"use client";

/**
 * Saving a plan also stocks the kitchen around it: the ingredients the cook
 * typed go onto the pantry shelf, and every dish in the plan is filed in My
 * recipes. This is the glue that used to be missing between the planner and
 * the pantry, groceries and cookbook pages.
 */
import { db } from "./db";
import { getSignedInUserId, loadPlans } from "./plans";
import { MEAL_SLOTS, type MealPlanResult } from "./types";
import { restockPantry } from "./pantry";

export interface KitchenArchiveResult {
  pantryAdded: number;
  recipesAdded: number;
  signedIn: boolean;
}

interface MealRow {
  title: string;
  minutes: number;
  ingredients: string[];
  steps: string;
}

function recipeCategory(minutes: number): "quick" | "any" {
  return minutes > 0 && minutes <= 25 ? "quick" : "any";
}

function collectMeals(plans: MealPlanResult[]): MealRow[] {
  const seen = new Set<string>();
  const rows: MealRow[] = [];
  for (const plan of plans) {
    for (const day of plan.mealPlan ?? []) {
      for (const slot of MEAL_SLOTS) {
        const meal = day.meals?.[slot];
        const title = meal?.name?.trim().slice(0, 80) ?? "";
        const key = title.toLowerCase();
        if (!title || seen.has(key)) continue;
        seen.add(key);
        rows.push({
          title,
          minutes: Math.min(600, Math.max(1, Math.round(meal?.prepMinutes || 30))),
          ingredients: (meal?.ingredients ?? []).slice(0, 40),
          steps: (meal?.steps ?? []).join("\n").slice(0, 4000),
        });
      }
    }
  }
  return rows;
}

/** Files any meal not already in the cookbook; returns how many were added. */
async function fileMeals(
  userId: string,
  meals: MealRow[],
): Promise<number> {
  const sb = db();
  if (!sb || meals.length === 0) return 0;
  const { data: existing } = await sb
    .from("personal_recipes")
    .select("title")
    .eq("user_id", userId);
  const seen = new Set(
    (existing ?? []).map((row) => String(row.title ?? "").toLowerCase().trim()),
  );
  const rows = meals
    .filter((meal) => !seen.has(meal.title.toLowerCase()))
    .map((meal) => ({
      user_id: userId,
      title: meal.title,
      minutes: meal.minutes,
      category: recipeCategory(meal.minutes),
      ingredients: meal.ingredients,
      steps: meal.steps,
    }));
  if (rows.length === 0) return 0;
  const { error } = await sb.from("personal_recipes").insert(rows);
  return error ? 0 : rows.length;
}

export async function archivePlanToKitchen(
  plan: MealPlanResult,
  options: { stockPantry?: boolean } = {},
): Promise<KitchenArchiveResult> {
  // A plan copied from the community board carries the author's pantry, not
  // yours, so only its dishes belong in your kitchen.
  const pantryAdded =
    options.stockPantry === false
      ? 0
      : await restockPantry(plan.request?.ingredients ?? []);
  const uid = await getSignedInUserId();
  if (!uid) return { pantryAdded, recipesAdded: 0, signedIn: false };
  const recipesAdded = await fileMeals(uid, collectMeals([plan]));
  return { pantryAdded, recipesAdded, signedIn: true };
}

/**
 * Catches up plans saved before the kitchen was wired together: every plan's
 * ingredients go to the pantry and every dish into the cookbook.
 */
export async function syncKitchenFromPlans(): Promise<{
  plans: number;
  pantryAdded: number;
  recipesAdded: number;
}> {
  const plans = await loadPlans();
  if (plans.length === 0) return { plans: 0, pantryAdded: 0, recipesAdded: 0 };
  const ingredients = [
    ...new Set(
      plans.flatMap((saved) =>
        (saved.plan.request?.ingredients ?? []).map((name) => name.trim()),
      ),
    ),
  ].filter(Boolean);
  const pantryAdded = await restockPantry(ingredients);
  const uid = await getSignedInUserId();
  const recipesAdded = uid
    ? await fileMeals(
        uid,
        collectMeals(plans.map((saved) => saved.plan)),
      )
    : 0;
  return { plans: plans.length, pantryAdded, recipesAdded };
}
