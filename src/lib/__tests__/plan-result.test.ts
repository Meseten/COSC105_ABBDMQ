import { describe, expect, it } from "vitest";
import { parsePlanResult, type PlanRequest } from "../types";

const request: PlanRequest = {
  ingredients: ["rice", "egg"],
  avoid: [],
  servings: 2,
  days: 2,
  diet: "any",
  cuisine: "filipino",
  notes: "",
  budgetAmount: null,
};

const meal = (name: string) => ({
  name,
  description: "A test dish",
  usedAvailableIngredients: ["rice"],
  calories: 450,
  prepMinutes: 25,
  ingredients: ["1 cup rice", "1 egg"],
  steps: ["Cook the rice.", "Fry the egg."],
});

describe("parsePlanResult", () => {
  it("normalizes a complete plan and keeps the request", () => {
    const result = parsePlanResult(
      {
        mealPlan: [
          { day: 1, meals: { breakfast: meal("Sinangag"), lunch: meal("Adobo"), dinner: meal("Tinola") } },
          { day: 2, meals: { breakfast: meal("Tocino"), lunch: meal("Pancit"), dinner: meal("Nilaga") } },
        ],
        shoppingList: [{ itemName: "Eggs", quantity: "6", estimatedCost: 60 }],
        financialSummary: { totalEstimatedCost: 60, currency: "PHP", budgetStatus: "under" },
      },
      request,
    );

    expect(result.mealPlan).toHaveLength(2);
    expect(result.mealPlan[0].meals.dinner.name).toBe("Tinola");
    expect(result.mealPlan[0].meals.dinner.ingredients).toEqual(["1 cup rice", "1 egg"]);
    expect(result.mealPlan[0].meals.dinner.steps).toHaveLength(2);
    expect(result.shoppingList[0].estimatedCost).toBe(60);
    expect(result.request).toEqual(request);
    expect(Number.isNaN(Date.parse(result.generatedAt))).toBe(false);
  });

  it("fills missing slots and sums the shopping list when no total is given", () => {
    const result = parsePlanResult(
      {
        mealPlan: [
          { day: 1, meals: { breakfast: meal("Rice"), lunch: meal("Egg") } },
          { day: 2, meals: { breakfast: meal("Rice"), lunch: meal("Egg"), dinner: meal("Soup") } },
        ],
        shoppingList: [
          { itemName: "Rice", quantity: "1 kg", estimatedCost: 55 },
          { itemName: "Eggs", quantity: "6", estimatedCost: 45 },
        ],
      },
      request,
    );

    expect(result.mealPlan[0].meals.dinner.name).toBe("No meal planned");
    expect(result.financialSummary.totalEstimatedCost).toBe(100);
    expect(result.financialSummary.currency).toBe("PHP");
  });

  it("rejects an empty plan and a mostly-empty one", () => {
    expect(() => parsePlanResult({ mealPlan: [] }, request)).toThrow(/no days/);
    expect(() =>
      parsePlanResult(
        {
          mealPlan: [
            { day: 1, meals: { breakfast: { name: "" }, lunch: { name: "" }, dinner: meal("Soup") } },
          ],
        },
        request,
      ),
    ).toThrow(/mostly empty/);
  });

  it("defaults recipe fields when an older plan omits them", () => {
    const result = parsePlanResult(
      {
        mealPlan: [
          {
            day: 1,
            meals: {
              breakfast: { name: "Rice", description: "Plain rice" },
              lunch: { name: "Egg", description: "Fried egg" },
              dinner: { name: "Soup", description: "Vegetable soup" },
            },
          },
        ],
      },
      request,
    );

    expect(result.mealPlan[0].meals.breakfast.prepMinutes).toBe(0);
    expect(result.mealPlan[0].meals.breakfast.ingredients).toEqual([]);
    expect(result.mealPlan[0].meals.breakfast.steps).toEqual([]);
  });
});
