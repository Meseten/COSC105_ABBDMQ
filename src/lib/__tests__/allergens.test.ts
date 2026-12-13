import { describe, expect, it } from "vitest";
import { avoidMatches } from "../allergens";
import type { MealPlanResult, PlannedMeal } from "../types";

function meal(name: string, ingredients: string[]): PlannedMeal {
  return {
    name,
    description: "",
    usedAvailableIngredients: [],
    calories: 0,
    prepMinutes: 20,
    ingredients,
    steps: [],
  };
}

function plan(meals: PlannedMeal[]): MealPlanResult {
  return {
    mealPlan: [
      {
        day: 1,
        meals: { breakfast: meals[0], lunch: meals[1], dinner: meals[2] },
      },
    ],
    shoppingList: [],
    financialSummary: { totalEstimatedCost: 0, currency: "PHP", budgetStatus: "" },
    generatedAt: "2026-12-02T00:00:00.000Z",
    request: {
      ingredients: [],
      avoid: [],
      servings: 2,
      days: 1,
      diet: "",
      cuisine: "",
      notes: "",
      budgetAmount: null,
    },
  };
}

describe("avoidMatches", () => {
  it("finds a dish that uses an avoided ingredient", () => {
    const result = avoidMatches(
      plan([
        meal("Pork adobo", ["1 kg pork kasim"]),
        meal("Sinangag", ["2 cups rice"]),
        meal("Tinola", ["1 kg chicken"]),
      ]),
      ["pork"],
    );
    expect(result).toEqual([{ term: "pork", meals: ["Pork adobo"] }]);
  });

  it("handles plurals in the avoid list", () => {
    const result = avoidMatches(
      plan([meal("Egg fried rice", ["2 eggs"]), meal("Tinola", ["chicken"]), meal("Adobo", ["pork"])]),
      ["peanuts", "eggs"],
    );
    expect(result).toEqual([{ term: "egg", meals: ["Egg fried rice"] }]);
  });

  it("does not match a word inside a different word", () => {
    const result = avoidMatches(
      plan([meal("Eggplant omelette", ["1 eggplant"]), meal("Tinola", ["chicken"]), meal("Adobo", ["pork"])]),
      ["egg", "nut"],
    );
    expect(result).toEqual([]);
  });

  it("returns nothing when the avoid list is empty", () => {
    expect(avoidMatches(plan([meal("Adobo", ["pork"])]), [])).toEqual([]);
  });
});
