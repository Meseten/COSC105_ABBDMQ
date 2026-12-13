/**
 * Local peso estimates for shopping lists and pantry stock.
 *
 * The model is asked for prices, but a plan is still usable when it leaves a
 * cost out, and older saved plans predate the cost fields entirely. This table
 * gives every line a deterministic market-ish price so totals are never
 * silently zero. Everything here is an estimate, not a quotation.
 */
import type {
  FinancialSummary,
  MealPlanResult,
  PlanRequest,
  ShoppingItem,
} from "./types";

type BaseUnit = "kg" | "piece" | "litre";

interface PriceReference {
  /** Price in pesos for one base unit. */
  peso: number;
  unit: BaseUnit;
  /** Average grams for one piece when the item is sold by weight. */
  gramsPerPiece?: number;
}

/** Metro Manila market/grocery midpoints, late 2026. */
const PRICES: Record<string, PriceReference> = {
  rice: { peso: 52, unit: "kg" },
  egg: { peso: 9, unit: "piece" },
  "red onion": { peso: 120, unit: "kg", gramsPerPiece: 80 },
  onion: { peso: 110, unit: "kg", gramsPerPiece: 80 },
  garlic: { peso: 150, unit: "kg", gramsPerPiece: 5 },
  tomato: { peso: 90, unit: "kg", gramsPerPiece: 90 },
  cabbage: { peso: 110, unit: "kg", gramsPerPiece: 700 },
  carrot: { peso: 105, unit: "kg", gramsPerPiece: 80 },
  potato: { peso: 125, unit: "kg", gramsPerPiece: 130 },
  kalabasa: { peso: 55, unit: "kg" },
  squash: { peso: 55, unit: "kg" },
  ampalaya: { peso: 135, unit: "kg", gramsPerPiece: 200 },
  "bitter gourd": { peso: 135, unit: "kg" },
  sitaw: { peso: 130, unit: "kg" },
  "string beans": { peso: 130, unit: "kg" },
  talong: { peso: 120, unit: "kg", gramsPerPiece: 150 },
  eggplant: { peso: 120, unit: "kg" },
  okra: { peso: 90, unit: "kg" },
  sayote: { peso: 55, unit: "kg", gramsPerPiece: 250 },
  kangkong: { peso: 25, unit: "piece" },
  pechay: { peso: 20, unit: "piece" },
  "spring onion": { peso: 15, unit: "piece" },
  malunggay: { peso: 15, unit: "piece" },
  ginger: { peso: 120, unit: "kg", gramsPerPiece: 20 },
  calamansi: { peso: 5, unit: "piece" },
  lemon: { peso: 8, unit: "piece" },
  cucumber: { peso: 80, unit: "kg", gramsPerPiece: 200 },
  "pork kasim": { peso: 330, unit: "kg" },
  "pork liempo": { peso: 365, unit: "kg" },
  "ground pork": { peso: 320, unit: "kg" },
  pork: { peso: 340, unit: "kg" },
  beef: { peso: 400, unit: "kg" },
  chicken: { peso: 205, unit: "kg" },
  "chicken breast": { peso: 220, unit: "kg" },
  "chicken fillet": { peso: 220, unit: "kg" },
  galunggong: { peso: 300, unit: "kg" },
  tilapia: { peso: 170, unit: "kg" },
  bangus: { peso: 240, unit: "kg" },
  milkfish: { peso: 240, unit: "kg" },
  shrimp: { peso: 380, unit: "kg" },
  squid: { peso: 320, unit: "kg" },
  sardines: { peso: 20, unit: "piece" },
  "cooking oil": { peso: 150, unit: "litre" },
  oil: { peso: 150, unit: "litre" },
  sugar: { peso: 82, unit: "kg" },
  salt: { peso: 38, unit: "kg" },
  "soy sauce": { peso: 20, unit: "piece" },
  vinegar: { peso: 19, unit: "piece" },
  patis: { peso: 30, unit: "piece" },
  "fish sauce": { peso: 30, unit: "piece" },
  pepper: { peso: 20, unit: "piece" },
  "bay leaf": { peso: 15, unit: "piece" },
  milk: { peso: 32, unit: "piece" },
  butter: { peso: 85, unit: "piece" },
  cheese: { peso: 70, unit: "piece" },
  bread: { peso: 65, unit: "piece" },
  pasta: { peso: 25, unit: "piece" },
  noodles: { peso: 15, unit: "piece" },
  flour: { peso: 60, unit: "kg" },
  cornstarch: { peso: 25, unit: "piece" },
  tuna: { peso: 35, unit: "piece" },
  hotdog: { peso: 60, unit: "piece" },
  tocino: { peso: 70, unit: "piece" },
  longganisa: { peso: 70, unit: "piece" },
  tokwa: { peso: 30, unit: "piece" },
  tofu: { peso: 30, unit: "piece" },
  munggo: { peso: 90, unit: "kg" },
  "coconut milk": { peso: 35, unit: "piece" },
  mayo: { peso: 55, unit: "piece" },
  ketchup: { peso: 45, unit: "piece" },
  banana: { peso: 60, unit: "kg", gramsPerPiece: 120 },
  apple: { peso: 20, unit: "piece" },
  mango: { peso: 25, unit: "piece" },
};

/** Fallback for shelf items the table does not know. */
const UNKNOWN_ITEM_COST = 30;

const WEIGHT_UNITS: Record<string, number> = {
  kg: 1,
  kilo: 1,
  kilos: 1,
  g: 0.001,
  gram: 0.001,
  grams: 0.001,
  lb: 0.4536,
};

const VOLUME_UNITS: Record<string, number> = {
  l: 1,
  liter: 1,
  litre: 1,
  liters: 1,
  litres: 1,
  ml: 0.001,
  tbsp: 0.015,
  tablespoon: 0.015,
  tablespoons: 0.015,
  tsp: 0.005,
  teaspoon: 0.005,
  teaspoons: 0.005,
  cup: 0.24,
  cups: 0.24,
};

const COUNT_UNITS = new Set([
  "piece",
  "pieces",
  "pc",
  "pcs",
  "whole",
  "head",
  "heads",
  "clove",
  "cloves",
  "can",
  "cans",
  "bottle",
  "bottles",
  "pack",
  "packs",
  "packet",
  "packets",
  "sachet",
  "sachets",
  "bundle",
  "bundles",
  "bunch",
  "bunches",
  "stalk",
  "stalks",
  "loaf",
  "loaves",
]);

export function normalizeName(value: string): string {
  let name = value
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (name.endsWith("ies")) name = `${name.slice(0, -3)}y`;
  else if (name.endsWith("oes")) name = name.slice(0, -2);
  else if (name.endsWith("ses")) name = name.slice(0, -2);
  else if (name.endsWith("s") && !name.endsWith("ss")) name = name.slice(0, -1);
  return name;
}

const PRICE_MEMORY_KEY = "pantrypal.prices.v1";
let priceMemory: Record<string, number> | null = null;

function readPriceMemory(): Record<string, number> {
  if (priceMemory) return priceMemory;
  priceMemory = {};
  if (typeof window === "undefined") return priceMemory;
  try {
    const raw = window.localStorage.getItem(PRICE_MEMORY_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (parsed && typeof parsed === "object") {
      for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof value === "number" && Number.isFinite(value) && value > 0) {
          priceMemory[key] = Math.round(value);
        }
      }
    }
  } catch {
    // A broken value must not stop pricing; the table still works.
  }
  return priceMemory;
}

/** A price the cook typed for this item and quantity, kept on this device. */
function memoryKey(name: string, quantity: string): string {
  return `${normalizeName(name)}|${quantity.trim().toLowerCase()}`;
}

/**
 * Remembers a price the cook corrected at the market, so the next plan and
 * the next repair use their number instead of the metro average.
 */
export function rememberPrice(name: string, quantity: string, cost: number): void {
  if (!name.trim() || !Number.isFinite(cost) || cost <= 0) return;
  const key = memoryKey(name, quantity);
  const map = readPriceMemory();
  map[key] = Math.round(cost);
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PRICE_MEMORY_KEY, JSON.stringify(map));
  } catch {
    // Private mode or a full store: the in-memory copy still helps this page.
  }
}

function rememberedPrice(name: string, quantity: string): number | null {
  const value = readPriceMemory()[memoryKey(name, quantity)];
  return typeof value === "number" && value > 0 ? value : null;
}

function lookup(name: string): PriceReference | null {
  const wanted = normalizeName(name);
  if (!wanted) return null;
  const keys = Object.keys(PRICES).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    const nk = normalizeName(key);
    if (wanted === nk) return PRICES[key];
  }
  for (const key of keys) {
    const nk = normalizeName(key);
    if (wanted.includes(nk)) return PRICES[key];
  }
  return null;
}

interface ParsedQuantity {
  amount: number;
  kind: "weight" | "volume" | "count";
  /** kg, litres, or a plain count. */
  value: number;
}

export function parseQuantity(quantity: string): ParsedQuantity | null {
  const match = quantity
    .toLowerCase()
    .replace(/,/g, ".")
    .match(/(\d+(?:\.\d+)?)\s*([a-z.]*)/);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const unit = (match[2] ?? "").replace(/\./g, "").trim();
  if (WEIGHT_UNITS[unit] !== undefined) {
    return { amount, kind: "weight", value: amount * WEIGHT_UNITS[unit] };
  }
  if (VOLUME_UNITS[unit] !== undefined) {
    return { amount, kind: "volume", value: amount * VOLUME_UNITS[unit] };
  }
  if (!unit || COUNT_UNITS.has(unit)) {
    return { amount, kind: "count", value: amount };
  }
  return { amount, kind: "count", value: amount };
}

/** Price one shopping-list line, using the quantity when it is readable. */
export function estimateItemCost(name: string, quantity: string): number {
  const remembered = rememberedPrice(name, quantity);
  if (remembered !== null) return remembered;
  const ref = lookup(name);
  const parsed = parseQuantity(quantity);
  if (!ref) return UNKNOWN_ITEM_COST;
  if (!parsed) {
    // No usable amount: price a typical buy rather than nothing.
    return ref.unit === "kg" ? Math.max(5, Math.round(ref.peso * 0.5)) : ref.peso;
  }

  let cost: number;
  if (ref.unit === "kg") {
    if (parsed.kind === "weight") cost = parsed.value * ref.peso;
    else if (parsed.kind === "volume") cost = parsed.value * ref.peso;
    else if (ref.gramsPerPiece) {
      cost = (parsed.value * ref.gramsPerPiece * ref.peso) / 1000;
    } else {
      cost = parsed.value * ref.peso * 0.25;
    }
  } else if (ref.unit === "litre") {
    cost =
      parsed.kind === "volume"
        ? parsed.value * ref.peso
        : parsed.value * 0.75 * ref.peso;
  } else {
    if (parsed.kind === "count") cost = parsed.value * ref.peso;
    else if (parsed.kind === "weight" && ref.gramsPerPiece) {
      cost = ((parsed.value * 1000) / ref.gramsPerPiece) * ref.peso;
    } else if (parsed.kind === "weight") {
      cost = (parsed.value * 1000) / 100 * ref.peso;
    } else {
      cost = parsed.value * ref.peso;
    }
  }

  if (!Number.isFinite(cost) || cost <= 0) return UNKNOWN_ITEM_COST;
  return Math.max(5, Math.round(cost));
}

/** Fills a zero or missing price on every shopping-list line. */
export function fillShoppingCosts(items: ShoppingItem[]): ShoppingItem[] {
  return items.map((item) => ({
    ...item,
    estimatedCost:
      Number.isFinite(item.estimatedCost) && item.estimatedCost > 0
        ? Math.round(item.estimatedCost)
        : estimateItemCost(item.itemName, item.quantity),
  }));
}

/** Budget wording that never claims a total the list does not support. */
export function budgetStatusFor(
  total: number,
  budgetAmount: number | null,
  hasShopping: boolean,
): string {
  if (!hasShopping) return "Nothing to buy — the pantry covers this plan";
  if (budgetAmount === null) return "Estimate only — no budget set";
  return total <= budgetAmount ? "Under budget" : "Over budget";
}

export function summaryFor(
  shoppingList: ShoppingItem[],
  request: PlanRequest,
): FinancialSummary {
  const filled = fillShoppingCosts(shoppingList);
  const total = filled.reduce((acc, item) => acc + item.estimatedCost, 0);
  return {
    totalEstimatedCost: Math.round(total),
    currency: "PHP",
    budgetStatus: budgetStatusFor(
      total,
      request?.budgetAmount ?? null,
      filled.length > 0,
    ),
  };
}

function lines(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((s): s is string => typeof s === "string")
    : [];
}

function costOfLine(line: string): number {
  // "2 cups rice" -> name "rice", quantity "2 cups".
  const match = line.match(/^\s*(\d+(?:[.,]\d+)?\s*[a-zA-Z.]*)\s+(.*)$/);
  if (match) return estimateItemCost(match[2], match[1]);
  return estimateItemCost(line, "");
}

/**
 * What the pantry stock in a plan is worth: each meal's used ingredients,
 * priced from the ingredient lines that carry a quantity.
 */
export function estimatePantryUsed(plan: MealPlanResult): number {
  let total = 0;
  for (const day of plan.mealPlan ?? []) {
    for (const meal of Object.values(day.meals ?? {})) {
      if (!meal) continue;
      const used = Array.isArray(meal.usedAvailableIngredients)
        ? meal.usedAvailableIngredients
        : [];
      const ingredientLines = lines(meal.ingredients);
      for (const name of used) {
        const wanted = normalizeName(name);
        if (!wanted) continue;
        const line = ingredientLines.find((l) =>
          normalizeName(l).includes(wanted),
        );
        total += line ? costOfLine(line) : estimateItemCost(name, "");
      }
    }
  }
  return Math.round(total);
}

/**
 * Repairs a saved plan in place: fills missing line prices, makes the total
 * match the list, and restores a usable request for very old plans.
 */
export function repairPlan(plan: MealPlanResult): {
  plan: MealPlanResult;
  changed: boolean;
} {
  const fallbackRequest: PlanRequest = {
    ingredients: [],
    avoid: [],
    servings: 2,
    days: Array.isArray(plan?.mealPlan) ? Math.max(1, plan.mealPlan.length) : 1,
    diet: "",
    cuisine: "",
    notes: "",
    budgetAmount: null,
  };
  const request: PlanRequest = { ...fallbackRequest, ...(plan?.request ?? {}) };
  const shoppingList = fillShoppingCosts(
    Array.isArray(plan?.shoppingList) ? plan.shoppingList : [],
  );
  const financialSummary = summaryFor(shoppingList, request);
  const requestChanged = (
    [
      "ingredients",
      "avoid",
      "servings",
      "days",
      "diet",
      "cuisine",
      "notes",
      "budgetAmount",
    ] as const
  ).some(
    (key) =>
      JSON.stringify(plan?.request?.[key] ?? null) !==
      JSON.stringify(request[key]),
  );
  const changed =
    JSON.stringify(shoppingList) !== JSON.stringify(plan?.shoppingList ?? []) ||
    plan?.financialSummary?.totalEstimatedCost !==
      financialSummary.totalEstimatedCost ||
    plan?.financialSummary?.budgetStatus !== financialSummary.budgetStatus ||
    requestChanged;
  return {
    plan: {
      mealPlan: Array.isArray(plan?.mealPlan) ? plan.mealPlan : [],
      shoppingList,
      financialSummary,
      generatedAt: plan?.generatedAt ?? new Date().toISOString(),
      request,
    },
    changed,
  };
}
