import { describe, expect, it } from "vitest";
import {
  estimateItemCost,
  fillShoppingCosts,
  repairPlan,
  summaryFor,
} from "../prices";
import type { MealPlanResult, PlanRequest } from "../types";

const request: PlanRequest = {
  ingredients: ["rice", "eggs"],
  avoid: [],
  servings: 2,
  days: 1,
  diet: "",
  cuisine: "",
  notes: "",
  budgetAmount: null,
};

function plan(overrides: Partial<MealPlanResult> = {}): MealPlanResult {
  return {
    mealPlan: [
      {
        day: 1,
        meals: {
          breakfast: {
            name: "Sinangag at itlog",
            description: "",
            usedAvailableIngredients: ["rice", "eggs"],
            calories: 400,
            prepMinutes: 20,
            ingredients: ["1 cup rice", "2 pieces eggs"],
            steps: ["Fry the rice.", "Fry the eggs."],
          },
          lunch: {
            name: "Adobo",
            description: "",
            usedAvailableIngredients: ["pork"],
            calories: 500,
            prepMinutes: 40,
            ingredients: ["1 kg pork kasim"],
            steps: ["Simmer."],
          },
          dinner: {
            name: "Tinola",
            description: "",
            usedAvailableIngredients: [],
            calories: 400,
            prepMinutes: 35,
            ingredients: ["1 kg chicken"],
            steps: ["Boil."],
          },
        },
      },
    ],
    shoppingList: [],
    financialSummary: { totalEstimatedCost: 0, currency: "PHP", budgetStatus: "" },
    generatedAt: "2026-12-01T00:00:00.000Z",
    request,
    ...overrides,
  };
}

describe("estimateItemCost", () => {
  it("prices a count of pieces", () => {
    expect(estimateItemCost("eggs", "6 pieces")).toBe(54);
  });

  it("converts grams to kilos", () => {
    expect(estimateItemCost("rice", "1 kg")).toBe(52);
    expect(estimateItemCost("rice", "500 g")).toBe(26);
  });

  it("prices a fraction of a litre", () => {
    expect(estimateItemCost("cooking oil", "0.25 litre")).toBe(38);
  });

  it("handles a weight-sold item counted in pieces", () => {
    expect(estimateItemCost("pork kasim", "1 kg")).toBe(330);
    expect(estimateItemCost("garlic", "3 cloves")).toBeGreaterThan(0);
  });

  it("falls back to a sane price for unknown or unreadable lines", () => {
    expect(estimateItemCost("dragonfruit", "1 piece")).toBe(30);
    expect(estimateItemCost("rice", "")).toBe(26);
  });
});

describe("fillShoppingCosts", () => {
  it("fills only lines the model left at zero", () => {
    const filled = fillShoppingCosts([
      { itemName: "Rice", quantity: "1 kg", estimatedCost: 0 },
      { itemName: "Eggs", quantity: "6 pieces", estimatedCost: 70 },
    ]);
    expect(filled[0].estimatedCost).toBe(52);
    expect(filled[1].estimatedCost).toBe(70);
  });
});

describe("summaryFor", () => {
  it("sums the lines and compares them with the budget", () => {
    const summary = summaryFor(
      [
        { itemName: "Rice", quantity: "1 kg", estimatedCost: 52 },
        { itemName: "Eggs", quantity: "6 pieces", estimatedCost: 54 },
      ],
      { ...request, budgetAmount: 500 },
    );
    expect(summary.totalEstimatedCost).toBe(106);
    expect(summary.budgetStatus).toBe("Under budget");
  });

  it("flags an over-budget list", () => {
    const summary = summaryFor(
      [{ itemName: "Pork", quantity: "1 kg", estimatedCost: 330 }],
      { ...request, budgetAmount: 100 },
    );
    expect(summary.budgetStatus).toBe("Over budget");
  });

  it("says the pantry covers a plan with no shopping", () => {
    const summary = summaryFor([], request);
    expect(summary.totalEstimatedCost).toBe(0);
    expect(summary.budgetStatus).toMatch(/pantry covers/i);
  });
});

describe("repairPlan", () => {
  it("repairs an old plan whose total and lines were zero", () => {
    const old = {
      ...plan(),
      shoppingList: [{ itemName: "Eggs", quantity: "6 pieces", estimatedCost: 0 }],
      financialSummary: { totalEstimatedCost: 0, currency: "PHP", budgetStatus: "" },
    };
    const { plan: repaired, changed } = repairPlan(old);
    expect(changed).toBe(true);
    expect(repaired.shoppingList[0].estimatedCost).toBe(54);
    expect(repaired.financialSummary.totalEstimatedCost).toBe(54);
  });

  it("restores a request for plans saved before it existed", () => {
    const legacy = plan();
    // Simulate the oldest stored shape.
    delete (legacy as Partial<MealPlanResult>).request;
    const { plan: repaired } = repairPlan(legacy);
    expect(repaired.request.days).toBe(1);
    expect(repaired.request.servings).toBe(2);
  });

  it("is stable after a JSON round trip, so it does not rewrite plans on every load", () => {
    const { plan: repaired } = repairPlan(plan());
    const roundTripped = JSON.parse(JSON.stringify(repaired)) as MealPlanResult;
    expect(repairPlan(roundTripped).changed).toBe(false);
  });

  it("leaves a modern plan unchanged", () => {
    const clean = plan({
      shoppingList: [{ itemName: "Eggs", quantity: "6 pieces", estimatedCost: 54 }],
      financialSummary: {
        totalEstimatedCost: 54,
        currency: "PHP",
        budgetStatus: "Estimate only — no budget set",
      },
    });
    expect(repairPlan(clean).changed).toBe(false);
  });
});
