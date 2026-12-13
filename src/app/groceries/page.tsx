"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import {
  ArchiveRestore,
  CheckCircle2,
  Circle,
  Copy,
  Pencil,
  Plus,
  Printer,
  ShoppingCart,
  X,
} from "lucide-react";
import Masthead from "@/components/Masthead";
import Footer from "@/components/Footer";
import {
  addShoppingItem,
  loadPlans,
  removeShoppingItem,
  updateShoppingItem,
} from "@/lib/plans";
import { haptic } from "@/lib/haptics";
import SwipeToDelete from "@/components/SwipeToDelete";
import { loadChecks, setAllChecks, setCheck } from "@/lib/grocery";
import { restockPantry } from "@/lib/pantry";
import { estimateItemCost, rememberPrice } from "@/lib/prices";
import { Bar, ListRowsSkeleton } from "@/components/PageSkeletons";
import { pesos, type SavedPlan } from "@/lib/types";

interface LineForm {
  /** The line being changed; null means a new line. */
  original: string | null;
  name: string;
  quantity: string;
  cost: string;
}

export default function GroceriesPage() {
  const [plans, setPlans] = useState<SavedPlan[] | null>(null);
  const [planId, setPlanId] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [form, setForm] = useState<LineForm | null>(null);
  const [savingLine, setSavingLine] = useState(false);

  useEffect(() => {
    void loadPlans().then(async (list) => {
      setPlans(list);
      // Prefer a plan that actually needs shopping, but never hide a plan
      // whose pantry covered everything.
      const first = list.find((p) => p.plan.shoppingList.length > 0) ?? list[0];
      if (first) {
        setPlanId(first.id);
        setPicked(await loadChecks(first.id));
        setReady(true);
      }
    });
  }, []);

  const plan = useMemo(() => plans?.find((p) => p.id === planId) ?? null, [plans, planId]);
  const items = plan?.plan.shoppingList ?? [];
  const pickedCount = items.filter((i) => picked.includes(i.itemName)).length;
  const remaining = items
    .filter((i) => !picked.includes(i.itemName))
    .reduce((acc, i) => acc + i.estimatedCost, 0);
  const inBasket = items
    .filter((i) => picked.includes(i.itemName))
    .reduce((acc, i) => acc + i.estimatedCost, 0);

  const replacePlan = (next: SavedPlan) => {
    setPlans((prev) => prev?.map((p) => (p.id === next.id ? next : p)) ?? null);
  };

  const removeItem = async (name: string) => {
    if (!plan) return;
    const next = await removeShoppingItem(plan, name);
    replacePlan(next);
    setPicked((prev) => prev.filter((n) => n !== name));
    haptic();
  };

  const toggle = (name: string) => {
    if (!ready) return;
    const done = picked.includes(name);
    const next = done ? picked.filter((n) => n !== name) : [...picked, name];
    setPicked(next);
    if (planId) {
      void setCheck(planId, name, !done).then((status) => {
        if (status === "queued") {
          toast("Tick saved here. The account will catch up when online.");
        }
      });
    }
    if (next.length === items.length && items.length > 0) {
      toast.success("Basket complete. Magluto na!");
    }
  };

  const beginEdit = (name: string) => {
    const item = items.find((i) => i.itemName === name);
    if (!item) return;
    setForm({
      original: name,
      name: item.itemName,
      quantity: item.quantity,
      cost: String(item.estimatedCost),
    });
  };

  const beginAdd = () => {
    setForm({ original: null, name: "", quantity: "", cost: "" });
  };

  const saveLine = async () => {
    if (!plan || !form) return;
    const name = form.name.trim();
    if (!name) {
      toast.error("Name the item first.");
      return;
    }
    const typed = Number(form.cost.replace(/[^0-9.]/g, ""));
    const estimatedCost =
      Number.isFinite(typed) && typed > 0
        ? typed
        : estimateItemCost(name, form.quantity);
    setSavingLine(true);
    try {
      const next = form.original
        ? await updateShoppingItem(plan, form.original, {
            itemName: name,
            quantity: form.quantity,
            estimatedCost,
          })
        : await addShoppingItem(plan, {
            itemName: name,
            quantity: form.quantity,
            estimatedCost,
          });
      replacePlan(next);
      // The cook's corrected price is the best local estimate we have.
      if (Number.isFinite(typed) && typed > 0) {
        rememberPrice(name, form.quantity, estimatedCost);
      }
      if (form.original && picked.includes(form.original)) {
        setPicked((prev) => prev.filter((n) => n !== form.original));
      }
      setForm(null);
      toast.success(form.original ? "List line updated." : "Added to this list.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save that line.");
    } finally {
      setSavingLine(false);
    }
  };

  return (
    <>
      <Masthead />
      <main id="pp-main" className="mx-auto max-w-3xl px-5 sm:px-8">
        <section className="py-8">
          <h1 className="flex items-center gap-2 font-display text-3xl font-semibold">
            <ShoppingCart className="size-7 text-herb" aria-hidden="true" />
            Groceries
          </h1>
          <p className="mt-1 text-sm text-mute">
            One tick-off list per plan. Tick items as they land in the basket, edit a
            line when the market differs, then move what you bought onto the pantry
            shelf. A price you type is remembered on this device for next time.{" "}
            <Link
              href="/guide#groceries"
              className="font-bold text-herb underline underline-offset-4"
            >
              How this works
            </Link>
          </p>
        </section>

        {plans === null ? (
          <div>
            <Bar className="h-3 w-14" />
            <Bar className="mt-2 h-11 w-full max-w-md rounded-md" />
            <Bar className="mt-4 h-3 w-64 max-w-full" />
            <Bar className="mt-2 h-2 w-full rounded-full" />
            <ListRowsSkeleton rows={4} circle />
          </div>
        ) : plans.length === 0 ? (
          <div className="index-card max-w-xl p-6">
            <p className="font-display text-xl font-semibold">No shopping lists yet</p>
            <p className="mt-2 text-sm text-mute">
              A plan with missing ingredients generates a list of exactly what to buy.
              Draft one on the home page and it appears here.
            </p>
            <Link
              href="/"
              className="mt-4 inline-block rounded-sm bg-brake px-5 py-3 text-sm font-bold text-on-brake transition-opacity hover:opacity-90"
            >
              Write a plan
            </Link>
          </div>
        ) : (
          <>
            <label className="flex flex-col gap-1 text-sm font-bold">
              List for
              <select
                value={planId ?? ""}
                onChange={(e) => {
                  setPlanId(e.target.value);
                  setPicked([]);
                  setReady(false);
                  setForm(null);
                  void loadChecks(e.target.value).then((names) => {
                    setPicked(names);
                    setReady(true);
                  });
                }}
                className="h-11 max-w-md px-3 text-base font-normal"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                    {p.plan.shoppingList.length === 0 ? " (nothing to buy)" : ""}
                    {p.pinned ? " (pinned)" : ""}
                  </option>
                ))}
              </select>
            </label>

            {plan && (
              <>
                {items.length === 0 ? (
                  <div className="index-card my-5 p-5">
                    <p className="font-display text-lg font-semibold">Nothing to buy</p>
                    <p className="mt-1 text-sm text-mute">
                      Your pantry already covers every dish in this plan, so the market
                      list is empty. Add anything you still want to pick up.
                    </p>
                  </div>
                ) : (
                  <>
                    <p className="mt-3 text-sm text-mute">
                      {pickedCount} of {items.length} in the basket · {pesos(remaining)}{" "}
                      left to buy · {pesos(inBasket)} already picked
                    </p>
                    <div
                      role="progressbar"
                      aria-valuenow={pickedCount}
                      aria-valuemin={0}
                      aria-valuemax={items.length}
                      aria-label="Basket progress"
                      className="mt-2 h-2 overflow-hidden rounded-full bg-paper-deep"
                    >
                      <div
                        className="h-full rounded-full bg-herb transition-all duration-500"
                        style={{
                          width: `${items.length ? (pickedCount / items.length) * 100 : 0}%`,
                        }}
                      />
                    </div>

                    <ul className="index-card my-5 divide-y divide-line">
                      {items.map((item) => {
                        const done = picked.includes(item.itemName);
                        const editing = form?.original === item.itemName;
                        if (editing && form) {
                          return (
                            <li key={item.itemName} className="animate-rise px-3 py-3">
                              <form
                                onSubmit={(e) => {
                                  e.preventDefault();
                                  void saveLine();
                                }}
                                className="grid gap-2 sm:grid-cols-[1.3fr_0.9fr_0.6fr_auto]"
                              >
                                <input
                                  aria-label="Item name"
                                  value={form.name}
                                  maxLength={60}
                                  onChange={(e) =>
                                    setForm({ ...form, name: e.target.value })
                                  }
                                  className="h-10 px-3 text-sm"
                                />
                                <input
                                  aria-label="Quantity"
                                  value={form.quantity}
                                  maxLength={40}
                                  onChange={(e) =>
                                    setForm({ ...form, quantity: e.target.value })
                                  }
                                  placeholder="1 kg"
                                  className="h-10 px-3 text-sm"
                                />
                                <input
                                  aria-label="Estimated cost in pesos"
                                  value={form.cost}
                                  inputMode="decimal"
                                  onChange={(e) =>
                                    setForm({ ...form, cost: e.target.value })
                                  }
                                  placeholder="55"
                                  className="h-10 px-3 text-sm"
                                />
                                <div className="flex gap-1">
                                  <button
                                    type="submit"
                                    disabled={savingLine}
                                    className="min-h-10 rounded-full bg-herb px-4 text-sm font-bold text-paper disabled:opacity-60"
                                  >
                                    {savingLine ? "Saving..." : "Save"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setForm(null)}
                                    aria-label="Cancel edit"
                                    className="flex min-h-10 items-center justify-center rounded-full bg-paper-deep px-3 text-sm font-bold"
                                  >
                                    <X className="size-4" aria-hidden="true" />
                                  </button>
                                </div>
                              </form>
                            </li>
                          );
                        }
                        return (
                          <li key={item.itemName}>
                            <SwipeToDelete onDelete={() => void removeItem(item.itemName)}>
                              <div
                                className={`flex min-h-12 items-center gap-1 pr-1 transition-colors ${
                                  done ? "text-mute" : "hover:bg-paper-deep"
                                }`}
                              >
                                <button
                                  type="button"
                                  aria-pressed={done}
                                  disabled={!ready}
                                  onClick={() => toggle(item.itemName)}
                                  className="flex min-h-12 flex-1 items-center gap-3 py-2 pl-3 text-left"
                                >
                                  {done ? (
                                    <CheckCircle2
                                      className="size-5 shrink-0 text-herb"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <Circle
                                      className="size-5 shrink-0 text-mute"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span
                                    className={`flex-1 text-sm ${done ? "line-through" : "font-bold"}`}
                                  >
                                    {item.itemName}
                                  </span>
                                  <span className="text-xs text-mute">{item.quantity}</span>
                                  <span className="w-20 text-right text-sm font-bold text-sun-deep">
                                    ~{pesos(item.estimatedCost)}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Edit ${item.itemName}`}
                                  onClick={() => beginEdit(item.itemName)}
                                  className="flex size-9 shrink-0 items-center justify-center rounded-full text-mute transition-colors active:bg-paper-deep hover:text-herb"
                                >
                                  <Pencil className="size-4" aria-hidden="true" />
                                </button>
                              </div>
                            </SwipeToDelete>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}

                {form && form.original === null && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void saveLine();
                    }}
                    className="index-card mb-5 grid gap-2 p-3 sm:grid-cols-[1.3fr_0.9fr_0.6fr_auto]"
                  >
                    <input
                      aria-label="New item name"
                      value={form.name}
                      maxLength={60}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="Extra item, e.g. calamansi"
                      className="h-10 px-3 text-sm"
                    />
                    <input
                      aria-label="New item quantity"
                      value={form.quantity}
                      maxLength={40}
                      onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                      placeholder="1 pack"
                      className="h-10 px-3 text-sm"
                    />
                    <input
                      aria-label="New item estimated cost in pesos"
                      value={form.cost}
                      inputMode="decimal"
                      onChange={(e) => setForm({ ...form, cost: e.target.value })}
                      placeholder="30"
                      className="h-10 px-3 text-sm"
                    />
                    <div className="flex gap-1">
                      <button
                        type="submit"
                        disabled={savingLine}
                        className="min-h-10 rounded-full bg-herb px-4 text-sm font-bold text-paper disabled:opacity-60"
                      >
                        {savingLine ? "Adding..." : "Add"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm(null)}
                        aria-label="Cancel new item"
                        className="flex min-h-10 items-center justify-center rounded-full bg-paper-deep px-3 text-sm font-bold"
                      >
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </form>
                )}

                <div className="mb-10 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!planId) return;
                      const all = items.map((i) => i.itemName);
                      const clearing = all.every((n) => picked.includes(n));
                      setPicked(clearing ? [] : all);
                      void setAllChecks(planId, all, !clearing);
                    }}
                    className="min-h-11 rounded-sm border border-line bg-card px-4 text-sm font-bold transition-colors hover:border-herb hover:text-herb"
                  >
                    {pickedCount === items.length && items.length > 0
                      ? "Clear the basket"
                      : "Mark everything picked"}
                  </button>
                  <button
                    type="button"
                    onClick={beginAdd}
                    className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-line bg-card px-4 text-sm font-bold transition-colors hover:border-herb hover:text-herb"
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    Add an item
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const text = `coci groceries for ${plan.title}\n\n${items
                        .map(
                          (i) =>
                            `[${picked.includes(i.itemName) ? "x" : " "}] ${i.itemName} (${i.quantity})`,
                        )
                        .join("\n")}`;
                      try {
                        await navigator.clipboard.writeText(text);
                        toast.success("List copied. Paste it anywhere.");
                      } catch {
                        toast.error("The browser blocked the copy.");
                      }
                    }}
                    className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-line bg-card px-4 text-sm font-bold transition-colors hover:border-herb hover:text-herb"
                  >
                    <Copy className="size-4" aria-hidden="true" />
                    Copy the list
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-line bg-card px-4 text-sm font-bold transition-colors hover:border-herb hover:text-herb"
                  >
                    <Printer className="size-4" aria-hidden="true" />
                    Print
                  </button>
                  <button
                    type="button"
                    disabled={picked.length === 0}
                    onClick={async () => {
                      try {
                        const added = await restockPantry(picked);
                        toast.success(
                          added
                            ? `${added} ${added === 1 ? "item" : "items"} moved to the pantry shelf.`
                            : "Those are already on the pantry shelf.",
                        );
                      } catch {
                        toast.error("Could not restock the pantry just now.");
                      }
                    }}
                    className="inline-flex min-h-11 items-center gap-2 rounded-sm border border-line bg-card px-4 text-sm font-bold transition-colors hover:border-herb hover:text-herb disabled:opacity-60"
                  >
                    <ArchiveRestore className="size-4" aria-hidden="true" />
                    Move picked to pantry
                  </button>
                  <Link
                    href="/saved"
                    className="inline-flex min-h-11 items-center rounded-sm border border-line bg-card px-4 text-sm font-bold transition-colors hover:border-herb hover:text-herb"
                  >
                    Back to the kitchen
                  </Link>
                </div>
              </>
            )}
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
