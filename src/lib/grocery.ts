"use client";

/**
 * Grocery ticks per plan. On this device always, on the account when there is
 * one, so the same list opens on the phone at the market.
 */
import { db } from "./db";
import { getSignedInUserId } from "./plans";
import { flushSyncQueue, queueSync, registerSyncExecutor, type SyncStatus } from "./sync-queue";

const KEY = "pantrypal.grocery.v2";

type LocalMap = Record<string, string[]>;

function readLocal(): LocalMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? (parsed as LocalMap) : {};
  } catch {
    return {};
  }
}

function writeLocal(map: LocalMap): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(map));
  } catch {
    // Storage blocked; ticks still work this visit.
  }
}

/** Household id for shared ticks, or null when this cook is alone. */
async function householdScope(
  sb: NonNullable<ReturnType<typeof db>>,
  uid: string,
): Promise<string | null> {
  const { data } = await sb
    .from("household_members")
    .select("household_id")
    .eq("user_id", uid)
    .maybeSingle();
  return data?.household_id ? String(data.household_id) : null;
}

export async function loadChecks(planId: string): Promise<string[]> {
  const uid = await getSignedInUserId();
  const sb = uid ? db() : null;
  if (!uid || !sb) return readLocal()[planId] ?? [];
  await flushSyncQueue();
  const hid = await householdScope(sb, uid);
  const base = sb
    .from("grocery_checks")
    .select("item_name")
    .eq("plan_id", planId)
    .eq("checked", true);
  const scoped = hid
    ? base.or(`user_id.eq.${uid},household_id.eq.${hid}`)
    : base.eq("user_id", uid);
  const { data, error } = await scoped;
  if (error) return readLocal()[planId] ?? [];
  const names = [...new Set((data ?? []).map((r) => String(r.item_name)))];
  const map = readLocal();
  map[planId] = names;
  writeLocal(map);
  return names;
}

/** One item at a time, so two phones cannot overwrite each other's basket. */
export async function setCheck(
  planId: string,
  itemName: string,
  checked: boolean,
): Promise<SyncStatus> {
  const map = readLocal();
  const next = new Set(map[planId] ?? []);
  if (checked) next.add(itemName);
  else next.delete(itemName);
  map[planId] = [...next];
  writeLocal(map);

  const uid = await getSignedInUserId();
  const sb = uid ? db() : null;
  if (!uid || !sb) return "local";
  const hid = await householdScope(sb, uid);
  const result = checked
    ? await sb.from("grocery_checks").upsert(
        {
          user_id: uid,
          household_id: hid,
          plan_id: planId,
          item_name: itemName,
          checked: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,plan_id,item_name" },
      )
    : await sb
        .from("grocery_checks")
        .delete()
        .eq("plan_id", planId)
        .eq("item_name", itemName)
        .eq(hid ? "household_id" : "user_id", hid ?? uid);
  if (result.error) return queueSync("grocery-set", { planId, itemName, checked });
  return "synced";
}

/** Mark-all and clear-all controls fan out into independent item writes. */
export async function setAllChecks(
  planId: string,
  names: string[],
  checked: boolean,
): Promise<void> {
  for (const name of names) await setCheck(planId, name, checked);
}

registerSyncExecutor(["grocery-set"], async (op) => {
  const sb = db();
  const uid = await getSignedInUserId();
  if (!sb || !uid) throw new Error("Sign in to finish syncing the grocery list.");
  const planId = String(op.payload.planId);
  const itemName = String(op.payload.itemName);
  const checked = Boolean(op.payload.checked);
  const hid = await householdScope(sb, uid);
  const result = checked
    ? await sb.from("grocery_checks").upsert(
        {
          user_id: uid,
          household_id: hid,
          plan_id: planId,
          item_name: itemName,
          checked: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,plan_id,item_name" },
      )
    : await sb
        .from("grocery_checks")
        .delete()
        .eq("plan_id", planId)
        .eq("item_name", itemName)
        .eq(hid ? "household_id" : "user_id", hid ?? uid);
  if (result.error) throw new Error(result.error.message);
});
