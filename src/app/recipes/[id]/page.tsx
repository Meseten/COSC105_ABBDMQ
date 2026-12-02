"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  ArrowLeft,
  Camera,
  Carrot,
  ChefHat,
  Clock3,
  Copy,
  Heart,
  MessageCircle,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import Masthead from "@/components/Masthead";
import { Bar } from "@/components/PageSkeletons";
import Footer from "@/components/Footer";
import BackButton from "@/components/BackButton";
import { PanMascot } from "@/components/ChefDock";
import { db } from "@/lib/db";
import { useSession } from "@/lib/auth";
import { stashRecipeHandoff } from "@/lib/plans";
import { photoProblem, removePhoto, uploadPhoto } from "@/lib/photos";

interface Recipe {
  id: string;
  title: string;
  minutes: number;
  category: string;
  ingredients: string[];
  steps: string;
  favorite: boolean;
  photo_url: string | null;
  created_at: string;
}

const CATEGORIES = [
  { code: "any", label: "Everyday" },
  { code: "quick", label: "Quick & easy" },
  { code: "veg", label: "Vegetable-forward" },
  { code: "protein", label: "High protein" },
  { code: "budget", label: "Budget saver" },
  { code: "party", label: "Pulutan & parties" },
];

const COOK_KEY = "pantrypal.cook.v1";

function doneStepsFor(recipeId: string): number[] {
  try {
    const all = JSON.parse(window.localStorage.getItem(COOK_KEY) ?? "{}");
    const val = all[recipeId];
    return Array.isArray(val) ? (val as number[]) : [];
  } catch {
    return [];
  }
}

function writeDoneSteps(recipeId: string, steps: number[]): void {
  try {
    const all = JSON.parse(window.localStorage.getItem(COOK_KEY) ?? "{}");
    all[recipeId] = steps;
    window.localStorage.setItem(COOK_KEY, JSON.stringify(all));
  } catch {
    // storage blocked; cook mode still works this visit
  }
}

/** User recipes store steps as freeform text; cook mode treats
 * each line or numbered item as one check-off step. Numbering a
 * paragraph dumps is the author's job, bullets are already there. */
function parseSteps(steps: string): string[] {
  return steps
    .split(/\n+/)
    .map((line) => line.trim().replace(/^\d+[.)]\s*/, ""))
    .filter(Boolean)
    .slice(0, 15);
}

export default function RecipeDetailPage() {
  const session = useSession();
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [recipe, setRecipe] = useState<Recipe | null | "missing">(null);
  const [done, setDone] = useState<number[]>([]);
  const [editing, setEditing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editMinutes, setEditMinutes] = useState("30");
  const [editCategory, setEditCategory] = useState("any");
  const [editIngredients, setEditIngredients] = useState("");
  const [editSteps, setEditSteps] = useState("");

  useEffect(() => {
    if (session === undefined) return;
    if (!session || session.user.is_anonymous) {
      setRecipe("missing");
      return;
    }
    let alive = true;
    void (async () => {
      const sb = db();
      if (!sb || !params?.id) {
        if (alive) setRecipe("missing");
        return;
      }
      const { data, error } = await sb
        .from("personal_recipes")
        .select("id, title, minutes, category, ingredients, steps, favorite, photo_url, created_at")
        .eq("id", String(params.id))
        .eq("user_id", session.user.id)
        .limit(1);
      if (!alive) return;
      if (error && error.code === "42501") {
        toast.error("That recipe belongs to another cook.");
        setRecipe("missing");
        return;
      }
      const row = (data ?? [])[0] as Recipe | undefined;
      if (row) {
        setRecipe(row);
        setDone(doneStepsFor(row.id));
      } else {
        setRecipe("missing");
      }
    })();
    return () => {
      alive = false;
    };
  }, [session, params]);

  const built = recipe !== "missing" && recipe !== null ? parseSteps(recipe.steps) : [];
  const doneCount = done.filter((n) => n < built.length && built[n]).length;
  const finishProgress = Math.round((doneCount / built.length) * 100);

  const toggleStep = (index: number) => {
    if (!recipe || recipe === "missing" || !built[index]) return;
    const next = done.includes(index)
      ? done.filter((n) => n !== index)
      : [...done, index];
    setDone(next);
    writeDoneSteps(recipe.id, next);
    if (next.length === built.length) toast.success("All steps checked. Serve while hot!");
  };

  const copyRecipe = async () => {
    if (!recipe || recipe === "missing") return;
    const text = [
      recipe.title,
      `coci recipe · about ${recipe.minutes} minutes`,
      "",
      "Ingredients:",
      ...recipe.ingredients.map((ing) => `- ${ing}`),
      "",
      "Steps:",
      ...parseSteps(recipe.steps).map((s, i) => `${i + 1}. ${s}`),
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Recipe copied. Paste it in chats, notes, anywhere.");
    } catch {
      toast.error("The browser blocked the copy.");
    }
  };

  const remove = async () => {
    if (!recipe || recipe === "missing") return;
    const sb = db();
    if (!sb) return;
    const { error } = await sb.from("personal_recipes").delete().eq("id", recipe.id);
    if (error) {
      toast.error("Could not remove the recipe.");
      return;
    }
    if (recipe.photo_url) await removePhoto(recipe.photo_url);
    toast.success("Recipe removed.");
    router.push("/recipes");
  };

  const toggleFavorite = async () => {
    if (!recipe || recipe === "missing") return;
    setRecipe({ ...recipe, favorite: !recipe.favorite });
    const sb = db();
    if (!sb) return;
    const { error } = await sb
      .from("personal_recipes")
      .update({ favorite: !recipe.favorite })
      .eq("id", recipe.id)
      .eq("user_id", session?.user?.id ?? "");
    if (error) {
      toast.error("Could not update the favorite.");
      setRecipe({ ...recipe, favorite: recipe.favorite });
    }
  };

  const startEdit = () => {
    if (!recipe || recipe === "missing") return;
    setEditTitle(recipe.title);
    setEditMinutes(String(recipe.minutes));
    setEditCategory(recipe.category);
    setEditIngredients(recipe.ingredients.join("\n"));
    setEditSteps(recipe.steps);
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!recipe || recipe === "missing") return;
    const title = editTitle.trim();
    if (title.length < 2) {
      toast.error("Give the recipe a name first.");
      return;
    }
    const sb = db();
    if (!sb) return;
    setSavingEdit(true);
    try {
      const ingredients = editIngredients
        .split(/[,\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 25);
      const minutes = Math.min(600, Math.max(1, Number(editMinutes) || 30));
      const { error } = await sb
        .from("personal_recipes")
        .update({
          title: title.slice(0, 80),
          minutes,
          category: editCategory,
          ingredients,
          steps: editSteps.slice(0, 4000),
        })
        .eq("id", recipe.id)
        .eq("user_id", session?.user?.id ?? "");
      if (error) throw error;
      setRecipe({
        ...recipe,
        title: title.slice(0, 80),
        minutes,
        category: editCategory,
        ingredients,
        steps: editSteps.slice(0, 4000),
      });
      setEditing(false);
      toast.success("Recipe updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update the recipe.");
    } finally {
      setSavingEdit(false);
    }
  };

  const uploadRecipePhoto = async (file: File) => {
    if (!recipe || recipe === "missing" || !session?.user) return;
    const problem = photoProblem(file);
    if (problem) {
      toast.error(problem);
      return;
    }
    setPhotoBusy(true);
    try {
      const url = await uploadPhoto(session.user.id, file);
      const sb = db();
      if (!sb) {
        await removePhoto(url);
        throw new Error("Storage not configured.");
      }
      const previous = recipe.photo_url;
      const { error } = await sb
        .from("personal_recipes")
        .update({ photo_url: url })
        .eq("id", recipe.id)
        .eq("user_id", session.user.id);
      if (error) {
        await removePhoto(url);
        throw error;
      }
      if (previous) await removePhoto(previous);
      setRecipe({ ...recipe, photo_url: url });
      toast.success("Photo added to the recipe.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not upload that photo.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const clearRecipePhoto = async () => {
    if (!recipe || recipe === "missing" || !recipe.photo_url) return;
    const sb = db();
    if (!sb) return;
    const previous = recipe.photo_url;
    setPhotoBusy(true);
    try {
      const { error } = await sb
        .from("personal_recipes")
        .update({ photo_url: null })
        .eq("id", recipe.id)
        .eq("user_id", session?.user?.id ?? "");
      if (error) throw error;
      setRecipe({ ...recipe, photo_url: null });
      await removePhoto(previous);
      toast.success("Recipe photo removed.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove the photo.");
    } finally {
      setPhotoBusy(false);
    }
  };

  if (recipe === null) {
    return (
      <>
        <Masthead />
        <main id="pp-main" aria-busy="true" className="mx-auto max-w-3xl px-5 sm:px-8">
          <div className="py-6">
            <Bar className="h-9 w-2/3 max-w-sm" />
            <Bar className="mt-2 h-3 w-48 max-w-full" />
            <div className="mt-4 flex gap-2">
              <Bar className="h-9 w-24 rounded-full" />
              <Bar className="h-9 w-24 rounded-full" />
              <Bar className="h-9 w-20 rounded-full" />
            </div>
            <Bar className="mt-5 aspect-[16/9] w-full rounded-sm" />
            <div className="mt-6 grid gap-6 sm:grid-cols-[1fr_1.4fr]">
              <div>
                <Bar className="h-5 w-28" />
                {[0, 1, 2, 3, 4].map((i) => (
                  <Bar key={i} className="mt-2 h-3 w-full" />
                ))}
              </div>
              <div>
                <Bar className="h-5 w-20" />
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="mt-3 space-y-1.5">
                    <Bar className="h-3 w-4/5" />
                    <Bar className="h-3 w-3/5" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  if (recipe === "missing") {
    return (
      <>
        <Masthead />
        <main id="pp-main" className="mx-auto max-w-2xl px-5 py-12 sm:px-8">
          <BackButton fallbackHref="/recipes" label="Back to My recipes" />
          <div className="mt-4 border-t border-line pt-6">
            <h1 className="font-display text-xl font-semibold">Not on this bookshelf</h1>
            <p className="mt-1 text-sm text-mute">
              That recipe either doesn&apos;t exist, was removed, or belongs to someone
              else&apos;s cookbook. Yours are under My recipes.
            </p>
            <Link
              href="/recipes"
              className="mt-4 inline-flex min-h-11 items-center rounded-full bg-herb px-5 text-sm font-bold text-paper active:opacity-70"
            >
              <ArrowLeft className="mr-1 inline size-4" aria-hidden="true" />
              Back to My recipes
            </Link>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  return (
    <>
      <Masthead />
      <main id="pp-main" className="mx-auto max-w-3xl px-5 pb-24 pt-0 sm:px-8">
        <div className="pt-6">
          <BackButton fallbackHref="/recipes" label="Back to My recipes" />
        </div>

        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-[2rem] leading-tight font-semibold">
              {recipe.title}
            </h1>
            <p className="mt-0.5 inline-flex items-center gap-1 text-sm text-mute">
              <Clock3 className="size-4" aria-hidden="true" />
              {recipe.minutes} mins to cook
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={startEdit}
              aria-label={`Edit ${recipe.title}`}
              title="Edit this recipe"
              className="flex size-10 items-center justify-center rounded-full text-mute transition-colors hover:text-herb"
            >
              <Pencil className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                void copyRecipe();
              }}
              aria-label={`Copy ${recipe.title} as text`}
              title="Copy this recipe"
              className="flex size-10 items-center justify-center rounded-full text-mute transition-colors hover:text-herb"
            >
              <Copy className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-pressed={recipe.favorite}
              onClick={() => void toggleFavorite()}
              aria-label={recipe.favorite ? `Unfavorite ${recipe.title}` : `Favorite ${recipe.title}`}
              className={`flex size-10 items-center justify-center rounded-full transition-colors ${
                recipe.favorite ? "bg-sun text-paper" : "text-mute hover:text-sun-deep"
              }`}
            >
              <Heart
                className="size-5"
                aria-hidden="true"
                {...(recipe.favorite ? { fill: "currentColor" } : {})}
              />
            </button>
            <button
              type="button"
              onClick={() => {
                void remove();
              }}
              aria-label={`Remove ${recipe.title}`}
              className="flex size-10 items-center justify-center rounded-full text-brake transition-colors hover:bg-paper-deep"
            >
              <Trash2 className="size-5" aria-hidden="true" />
            </button>
          </div>
        </header>

        {recipe.photo_url && (
          <Image
            src={recipe.photo_url}
            alt={`${recipe.title} photo`}
            width={1200}
            height={800}
            sizes="(max-width: 768px) 100vw, 768px"
            className="mt-4 max-h-80 w-full rounded-sm object-cover"
          />
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label
            className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full bg-paper-deep px-4 text-xs font-bold transition-colors hover:text-herb ${
              photoBusy ? "pointer-events-none opacity-60" : ""
            }`}
          >
            <Camera className="size-4" aria-hidden="true" />
            {photoBusy ? "Working..." : recipe.photo_url ? "Replace photo" : "Add a photo"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={photoBusy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void uploadRecipePhoto(file);
              }}
            />
          </label>
          {recipe.photo_url && (
            <button
              type="button"
              disabled={photoBusy}
              onClick={() => void clearRecipePhoto()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-xs font-bold text-mute transition-colors hover:text-brake disabled:opacity-60"
            >
              <X className="size-3.5" aria-hidden="true" />
              Remove photo
            </button>
          )}
        </div>

        {editing && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveEdit();
            }}
            className="mt-5 flex flex-col gap-3 border-y border-line py-5"
          >
            <div className="flex flex-col gap-3 sm:flex-row">
              <label className="flex flex-1 flex-col gap-1 text-sm font-bold">
                Recipe name
                <input
                  type="text"
                  value={editTitle}
                  maxLength={80}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="h-11 px-3 text-base font-normal"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm font-bold sm:w-36">
                Cook time (min)
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={editMinutes}
                  onChange={(e) => setEditMinutes(e.target.value)}
                  className="h-11 px-3 text-base font-normal"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm font-bold sm:w-52">
                Category
                <select
                  value={editCategory}
                  onChange={(e) => setEditCategory(e.target.value)}
                  className="h-11 px-3 text-base font-normal"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="flex flex-col gap-1 text-sm font-bold">
              Ingredients (one per line)
              <textarea
                value={editIngredients}
                onChange={(e) => setEditIngredients(e.target.value)}
                rows={5}
                className="px-3 py-2 text-base font-normal"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-bold">
              How to cook it
              <textarea
                value={editSteps}
                onChange={(e) => setEditSteps(e.target.value)}
                rows={7}
                className="px-3 py-2 text-base font-normal"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={savingEdit}
                className="min-h-11 rounded-full bg-brake px-5 text-sm font-bold text-on-brake transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {savingEdit ? "Saving..." : "Save changes"}
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="min-h-11 rounded-full border border-line px-5 text-sm font-bold text-mute transition-colors hover:border-herb hover:text-herb"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <section className="mt-6 flex flex-col">
          <div className="border-t border-line py-4">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Carrot className="size-4 text-herb" aria-hidden="true" />
              Ingredients
            </h2>
            <ul className="mt-2 space-y-1.5 text-sm">
              {recipe.ingredients.length === 0 && (
                <li className="text-mute">The page left these blank.</li>
              )}
              {recipe.ingredients.map((ing) => (
                <li key={ing} className="flex gap-2">
                  <span aria-hidden="true" className="text-herb">
                    ·
                  </span>
                  {ing}
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-4 flex flex-col gap-2 border-t border-line pt-4">
            <button
              type="button"
              onClick={() => {
                stashRecipeHandoff(recipe.title, recipe.ingredients);
                toast.success("Recipe added. Finishing your plan on the home page.");
                router.push("/");
              }}
              className="min-h-11 rounded-full bg-brake px-5 py-3 text-sm font-bold text-on-brake transition-opacity hover:opacity-90 active:opacity-70"
            >
              Plan this recipe
            </button>
            <Link
              href={`/assistant?about=${encodeURIComponent(
                `What am I missing to make ${recipe.title}?`,
              )}`}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-paper-deep px-5 py-3 text-sm font-bold transition-colors active:opacity-70 hover:text-herb"
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              Ask Chef Pan about it
            </Link>
          </div>
        </section>

        {built.length > 0 && (
          <section className="mt-6">
            <header className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-bold">
                <ChefHat className="size-4 text-herb" aria-hidden="true" />
                Cook it
              </h2>
              <button
                type="button"
                onClick={() => {
                  setDone([]);
                  writeDoneSteps(recipe.id, []);
                }}
                className="min-h-9 rounded-full bg-paper-deep px-3 py-1 text-sm font-bold text-mute transition-colors active:opacity-70 hover:text-ink"
              >
                Start fresh
              </button>
            </header>
            <div
              role="progressbar"
              aria-valuenow={doneCount}
              aria-valuemin={0}
              aria-valuemax={built.length}
              aria-label="Cooking progress"
              className="mt-2 h-2 overflow-hidden rounded-full bg-paper-deep"
            >
              <div
                className="h-full rounded-full bg-herb transition-all duration-500"
                style={{ width: `${finishProgress}%` }}
              />
            </div>

            <ul className="mt-2 divide-y divide-line border-y border-line">
              {built.map((step, index) => {
                const ok = done.includes(index);
                return (
                  <li key={index}>
                    <button
                      type="button"
                      aria-pressed={ok}
                      onClick={() => toggleStep(index)}
                      className={`flex min-h-12 w-full items-start gap-3 px-3 py-3 text-left transition-colors ${
                        ok ? "text-mute" : "hover:bg-paper-deep active:bg-paper-deep"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          ok ? "bg-herb text-paper" : "bg-paper-deep"
                        }`}
                      >
                        {ok ? "✓" : index + 1}
                      </span>
                      <span className={`flex-1 text-sm leading-relaxed ${ok ? "line-through" : ""}`}>
                        {step}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <p className="mt-8 flex items-center gap-2 text-sm text-mute">
          <PanMascot className="size-5 text-mute" />
          Not sure about the next step? Ask Chef Pan from the pan in the corner.
        </p>
      </main>
      <Footer />
    </>
  );
}
