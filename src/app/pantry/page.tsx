"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { PackageOpen, Trash2, ArrowRight, Pencil, RefreshCw } from "lucide-react";
import Masthead from "@/components/Masthead";
import Footer from "@/components/Footer";
import SwipeToDelete from "@/components/SwipeToDelete";
import { haptic } from "@/lib/haptics";
import { useSession } from "@/lib/auth";
import { stashPantryHandoff } from "@/lib/plans";
import { syncKitchenFromPlans } from "@/lib/kitchen-sync";
import {
  addPantryItem,
  daysUntil,
  loadPantry,
  PANTRY_CATEGORIES,
  removePantryItem,
  updatePantryItem,
  type PantryItem,
} from "@/lib/pantry";
import { showUndo } from "@/lib/undo";
import { ListRowsSkeleton } from "@/components/PageSkeletons";

const QUICK = ["eggs", "rice", "garlic", "onion", "tomato", "canned tuna", "soy sauce", "vinegar"];

export default function PantryPage() {
  const session = useSession();
  const signedIn = session !== undefined && session !== null && !session.user.is_anonymous;
  const router = useRouter();
  const [items, setItems] = useState<PantryItem[] | null>(null);
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [category, setCategory] = useState<string>("other");
  const [expiresOn, setExpiresOn] = useState("");
  const [busy, setBusy] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editQuantity, setEditQuantity] = useState("");
  const [editCategory, setEditCategory] = useState<string>("other");
  const [editExpires, setEditExpires] = useState("");

  useEffect(() => {
    void loadPantry().then(setItems);
  }, []);

  const add = async (value?: string) => {
    const label = (value ?? name).trim();
    if (!label) {
      toast.error("Name the ingredient first.");
      return;
    }
    setBusy(true);
    try {
      const item = await addPantryItem({
        name: label,
        quantity,
        category,
        expiresOn: expiresOn || null,
      });
      setItems((cur) => [item, ...(cur ?? [])]);
      setName("");
      setQuantity("");
      setExpiresOn("");
      if (!value) {
        if (item.syncStatus === "queued") {
          toast(`${item.name} is on this device. The account will catch up when online.`);
        } else {
          toast.success(`${item.name} is on the shelf.`);
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not shelve that.");
    } finally {
      setBusy(false);
    }
  };

  const drop = (item: PantryItem) => {
    haptic();
    const index = (items ?? []).findIndex((i) => i.id === item.id);
    setItems((cur) => cur?.filter((i) => i.id !== item.id) ?? null);
    showUndo(
      `${item.name} removed.`,
      () =>
        setItems((cur) => {
          const list = cur ?? [];
          const at = Math.max(0, Math.min(index, list.length));
          return [...list.slice(0, at), item, ...list.slice(at)];
        }),
      async () => {
        try {
          const status = await removePantryItem(item.id);
          if (status === "queued") {
            toast("Removed here. The account will catch up when online.");
          }
        } catch {
          toast.error("Could not remove that just now.");
          setItems((cur) => (cur?.some((i) => i.id === item.id) ? cur : [item, ...(cur ?? [])]));
        }
      },
    );
  };

  const beginEdit = (item: PantryItem) => {
    setEditId(item.id);
    setEditName(item.name);
    setEditQuantity(item.quantity);
    setEditCategory(item.category);
    setEditExpires(item.expiresOn ?? "");
  };

  const saveEdit = async () => {
    if (!editId) return;
    try {
      const result = await updatePantryItem(editId, {
        name: editName,
        quantity: editQuantity,
        category: editCategory,
        expiresOn: editExpires || null,
      });
      if (result) {
        setItems((cur) =>
          cur?.map((i) => (i.id === result.item.id ? result.item : i)) ?? null,
        );
      }
      setEditId(null);
      toast.success(
        result?.syncStatus === "queued"
          ? "Updated here. The account will catch up when online."
          : "Shelf row updated.",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update that.");
    }
  };

  const stockFromPlans = async () => {
    setBusy(true);
    try {
      const result = await syncKitchenFromPlans();
      setItems(await loadPantry());
      if (result.plans === 0) {
        toast.error("No saved plans yet. Draft one first.");
      } else if (result.pantryAdded === 0 && result.recipesAdded === 0) {
        toast("Everything from your saved plans is already here.");
      } else {
        toast.success(
          `Stocked ${result.pantryAdded} pantry ${
            result.pantryAdded === 1 ? "item" : "items"
          } and ${result.recipesAdded} ${
            result.recipesAdded === 1 ? "dish" : "dishes"
          } from ${result.plans} saved ${result.plans === 1 ? "plan" : "plans"}.`,
        );
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not stock the kitchen.");
    } finally {
      setBusy(false);
    }
  };

  const sendToPlanner = () => {
    const names = (items ?? []).map((i) => i.name);
    if (names.length === 0) {
      toast.error("The shelf is empty. Add something first.");
      return;
    }
    stashPantryHandoff(names);
    toast.success("Poured into the planner. Set the rest there.");
    router.push("/");
  };

  const grouped = PANTRY_CATEGORIES.map((cat) => ({
    cat,
    rows: (items ?? []).filter((i) => i.category === cat),
  })).filter((g) => g.rows.length > 0);
  const soon = (items ?? []).filter((item) => {
    const left = daysUntil(item.expiresOn);
    return left !== null && left <= 3;
  });

  return (
    <>
      <Masthead />
      <main id="pp-main" className="mx-auto max-w-3xl px-5 pb-16 sm:px-8">
        <section className="pt-6 pb-4">
          <h1 className="flex items-center gap-2 font-display text-[2rem] leading-tight font-semibold">
            <PackageOpen className="size-6 text-herb" aria-hidden="true" />
            Your pantry
          </h1>
          <p className="mt-0.5 text-sm text-mute">
            What is already in the kitchen, so the planner stops guessing.{" "}
            {signedIn ? "Synced to your account." : "Kept on this device until you sign in."}{" "}
            Saving a plan stocks this shelf automatically; the button below catches up
            plans saved earlier.{" "}
            <Link href="/guide" className="font-bold text-herb underline underline-offset-4">
              How it works
            </Link>
          </p>
        </section>

        <div className="border-y border-line py-4">
          <div className="grid gap-3 sm:grid-cols-[1.3fr_0.8fr_0.8fr_1fr_auto]">
            <label className="block text-sm font-bold" htmlFor="pantry-name">
              Ingredient
              <input
                id="pantry-name"
                type="text"
                value={name}
                maxLength={60}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void add();
                  }
                }}
                placeholder="e.g. kangkong"
                className="mt-1 h-11 w-full px-3 text-base font-normal"
              />
            </label>
            <label className="block text-sm font-bold" htmlFor="pantry-qty">
              How much
              <input
                id="pantry-qty"
                type="text"
                value={quantity}
                maxLength={30}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="1 bundle"
                className="mt-1 h-11 w-full px-3 text-base font-normal"
              />
            </label>
            <label className="block text-sm font-bold" htmlFor="pantry-expiry">
              Use by
              <input
                id="pantry-expiry"
                type="date"
                value={expiresOn}
                onChange={(e) => setExpiresOn(e.target.value)}
                className="mt-1 h-11 w-full px-2 text-sm font-normal"
              />
            </label>
            <label className="block text-sm font-bold" htmlFor="pantry-cat">
              Kind
              <select
                id="pantry-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 h-11 w-full px-2 text-base font-normal"
              >
                {PANTRY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => void add()}
              disabled={busy}
              className="min-h-11 self-end rounded-full bg-herb px-5 text-sm font-bold text-paper transition-opacity hover:opacity-90 active:opacity-70 disabled:opacity-60"
            >
              Shelve it
            </button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-mute">Quick add</span>
            {QUICK.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void add(q)}
                className="rounded-full bg-paper-deep px-3 py-1.5 text-xs font-bold text-ink-soft transition-colors active:opacity-70 hover:text-herb"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {soon.length > 0 && (
          <div
            role="status"
            className="mt-4 rounded-sm border-l-4 border-sun bg-paper-deep px-4 py-3"
          >
            <p className="text-sm font-bold">Use these soon</p>
            <p className="mt-0.5 text-xs text-mute">
              {soon
                .slice(0, 6)
                .map((item) => {
                  const left = daysUntil(item.expiresOn);
                  const when =
                    left === null
                      ? ""
                      : left < 0
                        ? "past its date"
                        : left === 0
                          ? "today"
                          : `in ${left} ${left === 1 ? "day" : "days"}`;
                  return `${item.name} (${when})`;
                })
                .join(" · ")}
              {soon.length > 6 ? ` · +${soon.length - 6} more` : ""}
            </p>
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={sendToPlanner}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brake px-5 text-sm font-bold text-on-brake transition-opacity hover:opacity-90 active:opacity-70"
          >
            <ArrowRight className="size-4" aria-hidden="true" />
            Plan around this shelf
          </button>
          <button
            type="button"
            onClick={() => void stockFromPlans()}
            disabled={busy}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-paper-deep px-5 text-sm font-bold transition-colors active:opacity-70 hover:text-herb disabled:opacity-60"
          >
            <RefreshCw className="size-4" aria-hidden="true" />
            Stock from saved plans
          </button>
          <Link
            href="/groceries"
            className="inline-flex min-h-11 items-center rounded-full bg-paper-deep px-5 text-sm font-bold transition-colors active:opacity-70 hover:text-herb"
          >
            Shopping lists
          </Link>
        </div>

        {items === null ? (
          <div className="mt-2">
            <ListRowsSkeleton rows={5} />
          </div>
        ) : items.length === 0 ? (
          <div className="mt-2 border-t border-line py-8">
            <p className="text-base font-bold">Bare shelves</p>
            <p className="mt-1 text-sm text-mute">
              Add what you already own. Plans then lean on those first and cost less.
            </p>
          </div>
        ) : (
          <div className="mt-2 flex flex-col">
            {grouped.map(({ cat, rows }) => (
              <section key={cat} aria-label={cat} className="border-t border-line pt-4 pb-1">
                <h2 className="text-[11px] font-bold tracking-[0.14em] text-mute uppercase">
                  {cat}
                </h2>
                <ul className="mt-1 divide-y divide-line">
                  {rows.map((item) => (
                    <li key={item.id}>
                      {editId === item.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void saveEdit();
                          }}
                          className="grid gap-2 px-1 py-3 sm:grid-cols-[1.3fr_0.8fr_0.8fr_1fr_auto]"
                        >
                          <input
                            aria-label="Ingredient name"
                            value={editName}
                            maxLength={60}
                            onChange={(e) => setEditName(e.target.value)}
                            className="h-10 px-3 text-sm"
                          />
                          <input
                            aria-label="How much"
                            value={editQuantity}
                            maxLength={30}
                            onChange={(e) => setEditQuantity(e.target.value)}
                            className="h-10 px-3 text-sm"
                          />
                          <input
                            aria-label="Use by"
                            type="date"
                            value={editExpires}
                            onChange={(e) => setEditExpires(e.target.value)}
                            className="h-10 px-2 text-sm"
                          />
                          <select
                            aria-label="Kind"
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value)}
                            className="h-10 px-2 text-sm"
                          >
                            {PANTRY_CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                          <div className="flex gap-1">
                            <button
                              type="submit"
                              className="min-h-10 rounded-full bg-herb px-4 text-sm font-bold text-paper"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditId(null)}
                              className="min-h-10 rounded-full bg-paper-deep px-3 text-sm font-bold"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <SwipeToDelete onDelete={() => drop(item)}>
                          <div className="flex min-h-12 items-center gap-3 px-1">
                            <span className="min-w-0 flex-1 truncate text-sm font-bold">
                              {item.name}
                              {item.isLeftover && (
                                <span className="ml-1.5 rounded bg-sun/20 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-sun-deep uppercase">
                                  leftover
                                </span>
                              )}
                            </span>
                            {item.quantity && (
                              <span className="text-xs text-mute">{item.quantity}</span>
                            )}
                            {item.expiresOn && (
                              <span
                                className={`text-[11px] font-bold ${
                                  (daysUntil(item.expiresOn) ?? 99) <= 3
                                    ? "text-brake"
                                    : "text-mute"
                                }`}
                              >
                                use {new Date(`${item.expiresOn}T12:00:00`).toLocaleDateString("en-PH", { month: "short", day: "numeric" })}
                              </span>
                            )}
                            <button
                              type="button"
                              aria-label={`Edit ${item.name}`}
                              onClick={() => beginEdit(item)}
                              className="flex size-9 items-center justify-center rounded-full text-mute transition-colors active:bg-paper-deep hover:text-herb"
                            >
                              <Pencil className="size-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Remove ${item.name}`}
                              onClick={() => drop(item)}
                              className="flex size-9 items-center justify-center rounded-full text-mute transition-colors active:bg-paper-deep hover:text-brake"
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </button>
                          </div>
                        </SwipeToDelete>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            <p className="py-3 text-xs text-mute">
              {items.length} {items.length === 1 ? "ingredient" : "ingredients"} on the shelf
              {signedIn ? ", synced to this account" : ", on this device only"}.
            </p>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
