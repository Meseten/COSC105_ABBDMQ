"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { PackageOpen, Trash2, ArrowRight } from "lucide-react";
import Masthead from "@/components/Masthead";
import Footer from "@/components/Footer";
import { useSession } from "@/lib/auth";
import { stashPantryHandoff } from "@/lib/plans";
import {
  addPantryItem,
  loadPantry,
  PANTRY_CATEGORIES,
  removePantryItem,
  type PantryItem,
} from "@/lib/pantry";

const QUICK = ["eggs", "rice", "garlic", "onion", "tomato", "canned tuna", "soy sauce", "vinegar"];

export default function PantryPage() {
  const session = useSession();
  const signedIn = session !== undefined && session !== null && !session.user.is_anonymous;
  const router = useRouter();
  const [items, setItems] = useState<PantryItem[] | null>(null);
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [category, setCategory] = useState<string>("other");
  const [busy, setBusy] = useState(false);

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
      const item = await addPantryItem({ name: label, quantity, category });
      setItems((cur) => [item, ...(cur ?? [])]);
      setName("");
      setQuantity("");
      if (!value) toast.success(`${item.name} is on the shelf.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not shelve that.");
    } finally {
      setBusy(false);
    }
  };

  const drop = async (item: PantryItem) => {
    setItems((cur) => cur?.filter((i) => i.id !== item.id) ?? null);
    try {
      await removePantryItem(item.id);
    } catch {
      toast.error("Could not remove that just now.");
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
            {signedIn ? "Synced to your account." : "Kept on this device until you sign in."}
          </p>
        </section>

        <div className="border-y border-line py-4">
          <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr_1fr_auto]">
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

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={sendToPlanner}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brake px-5 text-sm font-bold text-on-brake transition-opacity hover:opacity-90 active:opacity-70"
          >
            <ArrowRight className="size-4" aria-hidden="true" />
            Plan around this shelf
          </button>
          <Link
            href="/groceries"
            className="inline-flex min-h-11 items-center rounded-full bg-paper-deep px-5 text-sm font-bold transition-colors active:opacity-70 hover:text-herb"
          >
            Shopping lists
          </Link>
        </div>

        {items === null ? (
          <p className="py-8 text-sm text-mute">
            <span className="simmer">Opening the cupboard...</span>
          </p>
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
                    <li key={item.id} className="flex min-h-12 items-center gap-3">
                      <span className="min-w-0 flex-1 truncate text-sm font-bold">{item.name}</span>
                      {item.quantity && (
                        <span className="text-xs text-mute">{item.quantity}</span>
                      )}
                      <button
                        type="button"
                        aria-label={`Remove ${item.name}`}
                        onClick={() => void drop(item)}
                        className="flex size-9 items-center justify-center rounded-full text-mute transition-colors active:bg-paper-deep hover:text-brake"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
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
