"use client";

import { db } from "./db";
import { grantPlanXp } from "./community";
import { flushSyncQueue, queueSync, registerSyncExecutor, type SyncStatus } from "./sync-queue";
import {
  planTitle,
  type MealPlanResult,
  type MealSlot,
  type PlannedMeal,
  type SavedPlan,
} from "./types";
import { repairPlan, summaryFor } from "./prices";

const LOCAL_KEY = "pantrypal.plans.v2";

/** One kitchen-to-planner handoff: a recipe pours its ingredients in. */
export const PANTRY_HANDOFF_KEY = "pantrypal.pantry.handoff.v1";

/** Stashes an ingredient list for the home planner to pick up on next view. */
export function stashPantryHandoff(ingredients: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PANTRY_HANDOFF_KEY, JSON.stringify(ingredients));
  } catch {
    // storage blocked; the button just won't refill the planner
  }
}

/** A cookbook recipe poured into the planner, name and ingredients included. */
export const RECIPE_HANDOFF_KEY = "pantrypal.recipe.handoff.v1";

export interface RecipeHandoff {
  title: string;
  ingredients: string[];
}

/** Stashes a recipe for the home planner to pick up on next view. */
export function stashRecipeHandoff(title: string, ingredients: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      RECIPE_HANDOFF_KEY,
      JSON.stringify({
        title: title.slice(0, 80),
        ingredients: ingredients.slice(0, 60),
      }),
    );
  } catch {
    // storage blocked; the button just won't refill the planner
  }
}

/** Takes the stashed recipe once; returns null when there is no handoff. */
export function pullRecipeHandoff(): RecipeHandoff | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(RECIPE_HANDOFF_KEY);
    if (raw === null) return null;
    window.localStorage.removeItem(RECIPE_HANDOFF_KEY);
    const parsed = JSON.parse(raw) as Partial<RecipeHandoff>;
    if (typeof parsed.title !== "string" || !Array.isArray(parsed.ingredients)) {
      return null;
    }
    return {
      title: parsed.title.slice(0, 80),
      ingredients: parsed.ingredients
        .filter((s): s is string => typeof s === "string")
        .slice(0, 60),
    };
  } catch {
    try {
      window.localStorage.removeItem(RECIPE_HANDOFF_KEY);
    } catch {
      // ignore
    }
    return null;
  }
}

/** Takes the stashed pantry once; returns null when there is no handoff. */
export function pullPantryHandoff(): string[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PANTRY_HANDOFF_KEY);
    if (raw === null) return null;
    window.localStorage.removeItem(PANTRY_HANDOFF_KEY);
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? (parsed as unknown[]).filter((s): s is string => typeof s === "string").slice(0, 60)
      : null;
  } catch {
    try {
      window.localStorage.removeItem(PANTRY_HANDOFF_KEY);
    } catch {
      // ignore
    }
    return null;
  }
}

function readLocal(): SavedPlan[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as SavedPlan[]) : [];
  } catch {
    return [];
  }
}

function writeLocal(plans: SavedPlan[]): void {
  try {
    window.localStorage.setItem(LOCAL_KEY, JSON.stringify(plans));
  } catch {
    // Storage full or blocked; the in-memory copy still works this visit.
  }
}

/**
 * Saved plans from before the cost fields existed (or from a model that left
 * a price out) are repaired on read, so no plan silently claims a ₱0 basket.
 */
function repairSavedPlans(plans: SavedPlan[]): {
  plans: SavedPlan[];
  changed: SavedPlan[];
} {
  const changed: SavedPlan[] = [];
  const repaired = plans.map((saved) => {
    const result = repairPlan(saved.plan);
    if (!result.changed) return saved;
    const next = { ...saved, plan: result.plan };
    changed.push(next);
    return next;
  });
  return { plans: repaired, changed };
}

/** Device copy, newest first. Works even with no account or offline. */
export function getLocalPlans(): SavedPlan[] {
  const { plans, changed } = repairSavedPlans(readLocal());
  if (changed.length > 0) writeLocal(plans);
  return plans.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

let cachedUserId: string | null | undefined;
let authBound = false;
let authLookup: Promise<string | null> | null = null;

function bindAuth(sb: NonNullable<ReturnType<typeof db>>): void {
  if (authBound) return;
  authBound = true;
  sb.auth.onAuthStateChange((_event, session) => {
    cachedUserId =
      session?.user && !session.user.is_anonymous ? session.user.id : null;
    authLookup = null;
  });
}

/** One cached session read, refreshed by Supabase's auth events. */
export async function getSignedInUserId(): Promise<string | null> {
  const sb = db();
  if (!sb) return null;
  bindAuth(sb);
  if (cachedUserId !== undefined) return cachedUserId;
  if (authLookup) return authLookup;
  authLookup = sb.auth
    .getSession()
    .then(({ data }) => {
      cachedUserId =
        data.session?.user && !data.session.user.is_anonymous
          ? data.session.user.id
          : null;
      return cachedUserId;
    })
    .finally(() => {
      authLookup = null;
    });
  return authLookup;
}

interface RemotePlanRow {
  id: string;
  title: string;
  created_at?: string;
  pinned?: boolean;
  user_id?: string;
  data?: { generatedAt?: string };
}

/** The household shelf for this cook, or null when there is no household. */
async function householdScope(
  sb: NonNullable<ReturnType<typeof db>>,
  userId: string,
): Promise<string | null> {
  const { data } = await sb
    .from("household_members")
    .select("household_id")
    .eq("user_id", userId)
    .maybeSingle();
  return data?.household_id ? String(data.household_id) : null;
}

/** Signed-in kitchen: pinned plans float to the top, then newest first. */
export async function loadPlans(): Promise<SavedPlan[]> {
  const userId = await getSignedInUserId();
  const sb = userId ? db() : null;
  if (!userId || !sb) return getLocalPlans();

  await flushSyncQueue();
  const householdId = await householdScope(sb, userId);
  const base = sb
    .from("meal_plans")
    .select("id, title, created_at, data, pinned, user_id")
    .order("created_at", { ascending: false })
    .limit(100);
  const scoped = householdId
    ? base.or(`user_id.eq.${userId},household_id.eq.${householdId}`)
    : base.eq("user_id", userId);
  const { data, error } = await scoped;

  // The device copy is a cache for offline reads, never a second source of truth.
  if (error || !Array.isArray(data)) return getLocalPlans();

  const remote = (data as RemotePlanRow[]).map((r) => ({
    id: String(r.id),
    title: String(r.title ?? "Plan"),
    createdAt: String(r.created_at ?? r.data?.generatedAt ?? ""),
    pinned: Boolean((r as { pinned?: boolean }).pinned),
    userId: r.user_id ? String(r.user_id) : undefined,
    plan: r.data as MealPlanResult,
  }));
  const { plans: repaired, changed } = repairSavedPlans(remote);
  writeLocal(repaired);
  // Persist the repair back to the account once, quietly. A failed write only
  // means the next load repairs it again.
  for (const saved of changed) {
    void sb
      .from("meal_plans")
      .update({ data: saved.plan })
      .eq("id", saved.id)
      .eq("user_id", userId)
      .then(() => undefined);
  }
  return sortPinnedFirst(repaired);
}

function sortPinnedFirst(plans: SavedPlan[]): SavedPlan[] {
  return plans.sort((a, b) => {
    const pinDiff = Number(b.pinned ?? false) - Number(a.pinned ?? false);
    if (pinDiff !== 0) return pinDiff;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

/** Saves locally for guests, or to the account for signed-in cooks. */
export async function savePlan(
  plan: MealPlanResult,
): Promise<SavedPlan & { syncStatus: SyncStatus }> {
  const saved: SavedPlan = {
    id: crypto.randomUUID(),
    title: planTitle(plan.request),
    createdAt: plan.generatedAt,
    plan,
  };
  const userId = await getSignedInUserId();
  const sb = userId ? db() : null;
  if (!userId || !sb) {
    writeLocal([saved, ...readLocal()]);
    return { ...saved, syncStatus: "local" };
  }

  const householdId = await householdScope(sb, userId);
  const { error } = await sb.from("meal_plans").insert({
    id: saved.id,
    user_id: userId,
    household_id: householdId,
    title: saved.title,
    data: {
      ...plan,
      request: plan.request, // kept whole so the shelf can replay the settings
    },
  });
  writeLocal([saved, ...readLocal().filter((p) => p.id !== saved.id)]);
  if (error) {
    queueSync("plan-insert", { saved });
    return { ...saved, syncStatus: "queued" };
  }
  void grantPlanXp(); // counted on the server, once per day
  return { ...saved, syncStatus: "synced" };
}

/** Mirrors an edited shopping list to the device and the account. */
async function persistEditedPlan(next: SavedPlan): Promise<SavedPlan> {
  writeLocal(readLocal().map((p) => (p.id === next.id ? next : p)));
  const userId = await getSignedInUserId();
  const sb = userId ? db() : null;
  if (userId && sb) {
    const { error } = await sb
      .from("meal_plans")
      .update({ data: next.plan })
      .eq("id", next.id)
      .eq("user_id", userId);
    if (error) queueSync("plan-remove-item", { saved: next });
  }
  return next;
}

/** Rebuilds a plan around a new shopping list and its corrected totals. */
function withShoppingList(saved: SavedPlan, list: SavedPlan["plan"]["shoppingList"]): SavedPlan {
  const plan = {
    ...saved.plan,
    shoppingList: list,
    financialSummary: summaryFor(list, saved.plan.request),
  };
  return { ...saved, plan };
}

/** Removes one shopping-list line and mirrors the edited plan to the account. */
export async function removeShoppingItem(
  saved: SavedPlan,
  itemName: string,
): Promise<SavedPlan> {
  return persistEditedPlan(
    withShoppingList(
      saved,
      saved.plan.shoppingList.filter((i) => i.itemName !== itemName),
    ),
  );
}

/** Edits a shopping-line name, quantity or price, keeping the total honest. */
export async function updateShoppingItem(
  saved: SavedPlan,
  itemName: string,
  patch: { itemName?: string; quantity?: string; estimatedCost?: number },
): Promise<SavedPlan> {
  const name = (patch.itemName ?? itemName).trim().slice(0, 60);
  if (!name) throw new Error("Name the item first.");
  const list = saved.plan.shoppingList.map((item) =>
    item.itemName === itemName
      ? {
          itemName: name,
          quantity: (patch.quantity ?? item.quantity).trim().slice(0, 40),
          estimatedCost:
            patch.estimatedCost === undefined
              ? item.estimatedCost
              : Math.max(0, Math.round(patch.estimatedCost)),
        }
      : item,
  );
  return persistEditedPlan(withShoppingList(saved, list));
}

/** Swaps two meals on a saved plan, so Tuesday can trade with Friday. */
export async function swapMeals(
  saved: SavedPlan,
  a: { day: number; slot: MealSlot },
  b: { day: number; slot: MealSlot },
): Promise<SavedPlan> {
  const ia = saved.plan.mealPlan.findIndex((d) => d.day === a.day);
  const ib = saved.plan.mealPlan.findIndex((d) => d.day === b.day);
  if (ia < 0 || ib < 0) throw new Error("That day is not on this plan.");
  if (ia === ib && a.slot === b.slot) return saved;
  const mealPlan = saved.plan.mealPlan.map((day) => ({
    ...day,
    meals: { ...day.meals },
  }));
  const first = mealPlan[ia].meals[a.slot];
  const second = mealPlan[ib].meals[b.slot];
  if (!first || !second) throw new Error("That meal is empty, so there is nothing to swap.");
  mealPlan[ia].meals[a.slot] = second;
  mealPlan[ib].meals[b.slot] = first;
  return persistEditedPlan({ ...saved, plan: { ...saved.plan, mealPlan } });
}

/** Adds a line the cook wants on this run (a market extra, say). */
export async function addShoppingItem(
  saved: SavedPlan,
  item: { itemName: string; quantity: string; estimatedCost: number },
): Promise<SavedPlan> {
  const name = item.itemName.trim().slice(0, 60);
  if (!name) throw new Error("Name the item first.");
  const list = [
    ...saved.plan.shoppingList,
    {
      itemName: name,
      quantity: item.quantity.trim().slice(0, 40),
      estimatedCost: Math.max(0, Math.round(item.estimatedCost)),
    },
  ];
  return persistEditedPlan(withShoppingList(saved, list));
}

export async function deletePlan(id: string): Promise<SyncStatus> {
  writeLocal(readLocal().filter((p) => p.id !== id));
  const userId = await getSignedInUserId();
  const sb = userId ? db() : null;
  if (!userId || !sb) return "local";
  const { error } = await sb.from("meal_plans").delete().eq("id", id).eq("user_id", userId);
  if (error) return queueSync("plan-delete", { id });
  return "synced";
}

/** Pins (or unpins) a plan; pinned plans lead the kitchen board. */
export async function setPinned(id: string, pinned: boolean): Promise<SyncStatus> {
  writeLocal(readLocal().map((p) => (p.id === id ? { ...p, pinned } : p)));
  const userId = await getSignedInUserId();
  const sb = userId ? db() : null;
  if (!userId || !sb) return "local";
  const { error } = await sb
    .from("meal_plans")
    .update({ pinned })
    .eq("id", id)
    .eq("user_id", userId);
  if (error) return queueSync("plan-pin", { id, pinned });
  return "synced";
}

registerSyncExecutor(
  ["plan-insert", "plan-delete", "plan-pin", "plan-remove-item"],
  async (op) => {
    const sb = db();
    const userId = await getSignedInUserId();
    if (!sb || !userId) throw new Error("Sign in to finish syncing this plan.");
    if (op.kind === "plan-insert") {
      const saved = op.payload.saved as SavedPlan;
      const { error } = await sb.from("meal_plans").insert({
        id: saved.id,
        user_id: userId,
        household_id: await householdScope(sb, userId),
        title: saved.title,
        data: { ...saved.plan, request: saved.plan.request },
      });
      if (error && error.code !== "23505") throw new Error(error.message);
      return;
    }
    if (op.kind === "plan-delete") {
      const { error } = await sb
        .from("meal_plans")
        .delete()
        .eq("id", String(op.payload.id))
        .eq("user_id", userId);
      if (error) throw new Error(error.message);
      return;
    }
    if (op.kind === "plan-pin") {
      const { error } = await sb
        .from("meal_plans")
        .update({ pinned: Boolean(op.payload.pinned) })
        .eq("id", String(op.payload.id))
        .eq("user_id", userId);
      if (error) throw new Error(error.message);
      return;
    }
    const saved = op.payload.saved as SavedPlan;
    const { error } = await sb
      .from("meal_plans")
      .update({ data: saved.plan })
      .eq("id", saved.id)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
  },
);

/** Renders a plan as a plain grocery-note text file for download/sharing. */
export function planToText(saved: SavedPlan): string {
  const { plan, title } = saved;
  const lines: string[] = [title, "".padEnd(Math.max(title.length, 20), "-"), ""];
  plan.mealPlan.forEach((day) => {
    lines.push(`Day ${day.day}`);
    const slots: Array<[string, PlannedMeal]> = [
      ["Breakfast", day.meals.breakfast],
      ["Lunch", day.meals.lunch],
      ["Dinner", day.meals.dinner],
    ];
    for (const [slot, meal] of slots) {
      lines.push(`  ${slot}: ${meal.name}`);
      if (meal.description) lines.push(`          ${meal.description}`);
      if (meal.prepMinutes > 0) lines.push(`          Prep and cook: ${meal.prepMinutes} min`);
      if ((meal.ingredients?.length ?? 0) > 0) {
        lines.push("          Ingredients:");
        for (const ingredient of meal.ingredients) lines.push(`            - ${ingredient}`);
      }
      if ((meal.steps?.length ?? 0) > 0) {
        lines.push("          Method:");
        meal.steps.forEach((step, index) => lines.push(`            ${index + 1}. ${step}`));
      }
    }
    lines.push("");
  });
  if (plan.shoppingList.length) {
    lines.push("Shopping list");
    for (const item of plan.shoppingList) {
      lines.push(`  [ ] ${item.itemName} (${item.quantity}) - ~${item.estimatedCost}`);
    }
    lines.push("");
  }
  const fin = plan.financialSummary;
  lines.push(
    `Estimated shopping total: ${fin.totalEstimatedCost} ${fin.currency} · ${fin.budgetStatus}`,
  );
  return lines.join("\n");
}
