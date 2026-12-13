"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import Masthead from "@/components/Masthead";
import Footer from "@/components/Footer";
import PlanView from "@/components/PlanView";
import CookMode from "@/components/CookMode";
import GroceryTrips from "@/components/GroceryTrips";
import WeekGrid from "@/components/WeekGrid";
import { deletePlan, loadPlans, planToText, setPinned, swapMeals } from "@/lib/plans";
import { haptic } from "@/lib/haptics";
import { Pin, Plus, Printer, X } from "lucide-react";
import { sharePlan } from "@/lib/community";
import { useSession } from "@/lib/auth";
import { getSignedInUserId } from "@/lib/plans";
import { loadSavedBoards, unsaveBoard } from "@/lib/saves";
import {
  addToCollection,
  collectionPostIds,
  createCollection,
  deleteCollection,
  loadCollections,
  removeFromCollection,
  type BoardCollection,
} from "@/lib/collections";
import { photoProblem, removePhoto, uploadPhoto } from "@/lib/photos";
import { BOARD_TAGS, TAG_LIMIT } from "@/lib/tags";
import type { PublicPlan } from "@/lib/community";
import { pesos, type SavedPlan } from "@/lib/types";
import { showUndo } from "@/lib/undo";
import { ListRowsSkeleton } from "@/components/PageSkeletons";

function fmtDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-PH", {
      month: "short",
      day: "numeric",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

function downloadText(name: string, text: string): void {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Boards by other cooks I bookmarked to try some week. */
function ToTryShelf() {
  const [rows, setRows] = useState<PublicPlan[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [uid, setUid] = useState<string | null>(null);
  const [shelves, setShelves] = useState<BoardCollection[]>([]);
  const [activeShelf, setActiveShelf] = useState<string | null>(null);
  const [shelfIds, setShelfIds] = useState<Set<string> | null>(null);
  const [loadingShelf, setLoadingShelf] = useState(false);
  const [newShelf, setNewShelf] = useState("");
  const [creatingShelf, setCreatingShelf] = useState(false);

  useEffect(() => {
    let alive = true;
    void getSignedInUserId().then(async (signedInId: string | null) => {
      if (!alive) return;
      setUid(signedInId);
      if (!signedInId) {
        setRows([]);
        return;
      }
      try {
        const [page, collections] = await Promise.all([
          loadSavedBoards(signedInId),
          loadCollections(signedInId),
        ]);
        if (!alive) return;
        setRows(page.rows);
        setNextCursor(page.nextCursor);
        setShelves(collections);
      } catch {
        if (alive) setRows([]);
      }
    });
    return () => {
      alive = false;
    };
  }, []);

  // The shelf filter needs its own item ids; reload when a shelf is picked or
  // another page of saved boards arrives.
  useEffect(() => {
    if (!activeShelf || !uid) {
      setShelfIds(null);
      setLoadingShelf(false);
      return;
    }
    let alive = true;
    setLoadingShelf(true);
    void collectionPostIds(activeShelf, uid)
      .then((ids) => {
        if (alive) setShelfIds(new Set(ids));
      })
      .catch(() => {
        if (alive) {
          setShelfIds(new Set());
          toast.error("Could not open that shelf.");
        }
      })
      .finally(() => {
        if (alive) setLoadingShelf(false);
      });
    return () => {
      alive = false;
    };
  }, [activeShelf, uid, rows]);

  const loadMore = async () => {
    const ownerId = await getSignedInUserId();
    if (!ownerId || !nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await loadSavedBoards(ownerId, nextCursor);
      setRows((cur) => [...(cur ?? []), ...page.rows]);
      setNextCursor(page.nextCursor);
    } catch {
      toast.error("Could not load more saved boards.");
    } finally {
      setLoadingMore(false);
    }
  };

  const refreshShelves = async () => {
    if (!uid) return;
    setShelves(await loadCollections(uid));
  };

  const selectShelf = (id: string | null) => {
    setActiveShelf(id);
    setShelfIds(null);
    setLoadingShelf(Boolean(id));
  };

  const createShelf = async () => {
    const name = newShelf.trim();
    if (!uid || !name || creatingShelf) return;
    setCreatingShelf(true);
    try {
      const shelf = await createCollection(uid, name);
      setShelves((current) => [shelf, ...current]);
      setNewShelf("");
      toast.success(`“${shelf.name}” is ready.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create the shelf.");
    } finally {
      setCreatingShelf(false);
    }
  };

  const removeShelf = async (shelf: BoardCollection) => {
    if (!uid) return;
    try {
      await deleteCollection(shelf.id, uid);
      setShelves((current) => current.filter((item) => item.id !== shelf.id));
      if (activeShelf === shelf.id) selectShelf(null);
      toast.success("Shelf removed.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove the shelf.");
    }
  };

  const addToShelf = async (postId: string, shelfId: string) => {
    if (!uid || !shelfId) return;
    try {
      await addToCollection(shelfId, postId, uid);
      await refreshShelves();
      if (activeShelf === shelfId) {
        setShelfIds((current) => new Set([...(current ?? []), postId]));
      }
      toast.success("Added to shelf.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add that board.");
    }
  };

  const removeFromShelf = async (postId: string) => {
    if (!uid || !activeShelf) return;
    try {
      await removeFromCollection(activeShelf, postId, uid);
      await refreshShelves();
      setShelfIds((current) => {
        const next = new Set(current ?? []);
        next.delete(postId);
        return next;
      });
      toast.success("Removed from shelf.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove that board.");
    }
  };

  const shelfName = shelves.find((shelf) => shelf.id === activeShelf)?.name ?? "shelf";
  const visibleRows = rows === null ? null : shelfIds ? rows.filter((row) => shelfIds.has(row.id)) : rows;

  if (rows === null) return null;
  if (rows.length === 0 && !nextCursor) return null;

  return (
    <section className="mt-8" aria-label="Boards to try">
      <h2 className="font-display text-xl font-semibold">Boards to try</h2>
      <p className="mt-1 text-xs text-mute">
        Other cooks you saved while browsing the community board.
      </p>
      <section className="mt-5 border-t border-line pt-4" aria-label="Shelves">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-display text-lg font-semibold">Shelves</h3>
          <span className="text-[11px] text-mute">
            {shelves.length === 0
              ? "Private to you"
              : `${shelves.length} shelf${shelves.length === 1 ? "" : "s"}`}
          </span>
        </div>
        <p className="mt-0.5 text-xs text-mute">
          Group the boards you want to cook together. Shelves are private to your account.
        </p>
        <div
          role="group"
          aria-label="Filter saved boards by shelf"
          className="mt-2 flex flex-wrap gap-1.5"
        >
          <button
            type="button"
            aria-pressed={activeShelf === null}
            onClick={() => selectShelf(null)}
            className={`min-h-11 rounded-full px-3 text-xs font-bold transition-colors ${
              activeShelf === null
                ? "bg-herb text-paper"
                : "bg-paper-deep text-ink-soft hover:text-herb"
            }`}
          >
            All saved
          </button>
          {shelves.map((shelf) => {
            const active = activeShelf === shelf.id;
            return (
              <span
                key={shelf.id}
                className={`inline-flex items-center overflow-hidden rounded-full ${
                  active ? "bg-herb text-paper" : "bg-paper-deep text-ink-soft"
                }`}
              >
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectShelf(shelf.id)}
                  className={`min-h-11 pr-1.5 pl-3 text-xs font-bold transition-colors ${
                    active ? "text-paper" : "hover:text-herb"
                  }`}
                >
                  {shelf.name}{" "}
                  <span className={active ? "text-paper/70" : "text-mute"}>{shelf.count}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${shelf.name}`}
                  onClick={() => void removeShelf(shelf)}
                  className={`flex size-11 items-center justify-center transition-colors ${
                    active ? "hover:bg-paper/15" : "hover:bg-ink/5 hover:text-brake"
                  }`}
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </span>
            );
          })}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void createShelf();
          }}
          className="mt-2 flex gap-2"
        >
          <label htmlFor="new-shelf" className="sr-only">
            New shelf name
          </label>
          <input
            id="new-shelf"
            type="text"
            value={newShelf}
            maxLength={40}
            onChange={(e) => setNewShelf(e.target.value)}
            placeholder="New shelf, e.g. weeknights"
            className="h-9 min-w-0 flex-1 rounded-full border border-line bg-card px-3 text-sm"
          />
          <button
            type="submit"
            disabled={creatingShelf || newShelf.trim().length === 0}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-herb px-3 text-xs font-bold text-paper transition-opacity active:opacity-70 disabled:opacity-50"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Add shelf
          </button>
        </form>
      </section>
      {loadingShelf ? (
        <ListRowsSkeleton rows={2} />
      ) : visibleRows && visibleRows.length === 0 ? (
        <p className="mt-4 border-t border-line pt-4 text-sm text-mute">
          No boards on this shelf yet. Pick “All saved” and add one below.
        </p>
      ) : (
      <ul className="mt-1 divide-y divide-line border-t border-line">
        {visibleRows?.map((b) => (
          <li key={b.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <Link
                href={`/community/${b.id}`}
                className="font-display font-semibold transition-colors hover:text-herb"
              >
                {b.title}
              </Link>
              <p className="truncate text-xs text-mute">
                {b.cook_name ?? "A cook"} · {b.plan.mealPlan.length} days ·{" "}
                ~{pesos(b.plan.financialSummary.totalEstimatedCost)}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {shelves.length > 0 &&
                (activeShelf ? (
                  <button
                    type="button"
                    aria-label={`Remove ${b.title} from ${shelfName}`}
                    onClick={() => void removeFromShelf(b.id)}
                    className="min-h-11 rounded-full bg-paper-deep px-3 text-xs font-bold text-mute transition-colors active:opacity-70 hover:text-herb"
                  >
                    Remove
                  </button>
                ) : (
                  <select
                    aria-label={`Add ${b.title} to a shelf`}
                    value=""
                    onChange={(e) => {
                      if (e.target.value) void addToShelf(b.id, e.target.value);
                    }}
                    className="h-11 max-w-[8.5rem] rounded-full border border-line bg-card px-2 text-xs font-bold text-mute"
                  >
                    <option value="">Add to shelf</option>
                    {shelves.map((shelf) => (
                      <option key={shelf.id} value={shelf.id}>
                        {shelf.name}
                      </option>
                    ))}
                  </select>
                ))}
              <button
                type="button"
                aria-label={`Drop ${b.title} from the shelf`}
                onClick={async () => {
                  try {
                    const ownerId = await getSignedInUserId();
                    if (ownerId) {
                      await unsaveBoard(b.id, ownerId);
                      // A saved board can also sit on several shelves; drop
                      // those rows too so counts never point at a missing save.
                      await Promise.all(
                        shelves.map((shelf) =>
                          removeFromCollection(shelf.id, b.id, ownerId).catch(() => {}),
                        ),
                      );
                      await refreshShelves();
                    }
                    setRows((prev) => (prev ?? []).filter((r) => r.id !== b.id));
                    setShelfIds((current) => {
                      if (!current) return current;
                      const next = new Set(current);
                      next.delete(b.id);
                      return next;
                    });
                  } catch {
                    /* shelf just keeps it this time */
                  }
                }}
                className="min-h-11 rounded-full bg-paper-deep px-3 text-xs font-bold text-mute transition-colors active:opacity-70 hover:text-brake"
              >
                Drop
              </button>
            </div>
          </li>
        ))}
      </ul>
      )}
      {nextCursor && (
        <button
          type="button"
          onClick={() => void loadMore()}
          disabled={loadingMore}
          className="mt-2 min-h-11 rounded-sm border border-line px-3 text-xs font-bold text-mute transition-colors hover:border-herb hover:text-herb disabled:opacity-60"
        >
          {loadingMore ? "Loading..." : "Load more saved boards"}
        </button>
      )}
    </section>
  );
}

export default function SavedPage() {
  const session = useSession();
  const signedIn = session !== undefined && session !== null && !session.user.is_anonymous;
  const myId = signedIn ? session?.user.id ?? null : null;
  const isMine = (saved: SavedPlan) => !saved.userId || saved.userId === myId;
  const [plans, setPlans] = useState<SavedPlan[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [sharing, setSharing] = useState<string | null>(null);
  const [shareTitle, setShareTitle] = useState("");
  const [shareVisibility, setShareVisibility] = useState<"public" | "buddies">("public");
  const [sharePhoto, setSharePhoto] = useState<File | null>(null);
  const [sharePreview, setSharePreview] = useState<string | null>(null);
  const [shareTags, setShareTags] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"days" | "week">("days");
  const [cookOpen, setCookOpen] = useState(false);

  useEffect(() => {
    if (session === undefined) return;
    let alive = true;
    setPlans(null);
    void loadPlans().then((list) => {
      if (alive) setPlans(list);
    });
    return () => {
      alive = false;
    };
  }, [session]);

  const resetSharePhoto = () => {
    if (sharePreview) URL.revokeObjectURL(sharePreview);
    setSharePhoto(null);
    setSharePreview(null);
  };

  // Leaving the dialog (backdrop, Cancel or a finished post) takes the local
  // preview with it so the blob URL is not left behind.
  const closeShare = () => {
    setSharing(null);
    setShareTitle("");
    setShareTags([]);
    resetSharePhoto();
  };

  useEffect(() => {
    return () => {
      if (sharePreview) URL.revokeObjectURL(sharePreview);
    };
  }, [sharePreview]);

  const doShare = async (saved: SavedPlan) => {
    let uploaded: string | undefined;
    try {
      let photoUrl: string | undefined;
      if (sharePhoto) {
        const uid = await getSignedInUserId();
        if (!uid) throw new Error("Sign in first to attach a photo.");
        photoUrl = await uploadPhoto(uid, sharePhoto);
        uploaded = photoUrl;
      }
      const id = await sharePlan(
        saved.plan,
        shareTitle,
        shareVisibility,
        photoUrl,
        shareTags,
      );
      closeShare();
      toast.success(
        shareVisibility === "buddies"
          ? "Posted for your comares only."
          : "Posted on the community board.",
      );
      window.open(`/community/${id}`, "_blank");
    } catch (err) {
      // The plan never reached the board, so the uploaded photo has no owner.
      if (uploaded) await removePhoto(uploaded);
      toast.error(err instanceof Error ? err.message : "Could not share the plan.");
    }
  };

  const togglePin = async (saved: SavedPlan) => {
    if (!isMine(saved)) return;
    const next = !saved.pinned;
    setPlans((cur) =>
      cur
        ? [...cur.map((p) => (p.id === saved.id ? { ...p, pinned: next } : p))].sort(
            (a, b) =>
              Number(b.pinned ?? false) - Number(a.pinned ?? false) ||
              b.createdAt.localeCompare(a.createdAt),
          )
        : cur,
    );
    const status = await setPinned(saved.id, next);
    toast.success(
      status === "queued"
        ? "Pinned here. The account will catch up when online."
        : next
          ? "Pinned to the top of the board."
          : "Unpinned.",
    );
  };

  const open = plans?.find((p) => p.id === openId) ?? null;

  const swapPlanMeals = async (
    a: { day: number; slot: "breakfast" | "lunch" | "dinner" },
    b: { day: number; slot: "breakfast" | "lunch" | "dinner" },
  ) => {
    if (!open) return;
    const next = await swapMeals(open, a, b);
    setPlans((cur) => cur?.map((p) => (p.id === next.id ? next : p)) ?? null);
    toast.success("Meals swapped. The shopping list still fits both.");
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? (plans ?? []).filter((p) => p.title.toLowerCase().includes(q)) : plans ?? [];
  }, [plans, query]);

  const stats = useMemo(() => {
    const list = plans ?? [];
    const days = list.reduce((acc, p) => acc + p.plan.mealPlan.length, 0);
    const total = list.reduce((acc, p) => acc + p.plan.financialSummary.totalEstimatedCost, 0);
    const pinned = list.filter((p) => p.pinned).length;
    return { count: list.length, days, total, pinned };
  }, [plans]);

  return (
    <>
      <Masthead />
      <main
        id="pp-main"
        className={`mx-auto max-w-2xl px-5 sm:px-8 ${open ? "print-hide" : ""}`}
      >
        <section className="pt-6 pb-4">
          <h1 className="font-display text-[2rem] leading-tight font-semibold">Your kitchen</h1>
          <p className="mt-0.5 text-sm text-mute">
            Every plan is a note pinned to the board, sorted the way a real line
            runs: tonight&apos;s work floats, the rest stacks below.{" "}
            {signedIn
              ? "Signed-in, so the board also syncs to your account."
              : "Not signed in, so the board lives on this device only."}{" "}
            <Link href="/login" className="font-bold text-herb underline underline-offset-4">
              {signedIn ? "Profile" : "Sign in to sync"}
            </Link>
          </p>
          {stats.count > 0 && (
            <div className="mt-4 flex flex-wrap gap-2 text-sm">
              <span className="rounded-full bg-paper-deep px-3 py-1.5 text-xs font-bold">
                {stats.count} {stats.count === 1 ? "plan" : "plans"} on the board
              </span>
              <span className="rounded-full bg-paper-deep px-3 py-1.5 text-xs font-bold">
                {stats.days} {stats.days === 1 ? "day" : "days"} of meals drafted
              </span>
              <span className="rounded-full bg-paper-deep px-3 py-1.5 text-xs font-bold text-sun-deep">
                ~{pesos(stats.total)} groceries to buy across these plans
              </span>
              {stats.pinned > 0 && (
                <span className="rounded-full bg-paper-deep px-3 py-1.5 text-xs font-bold text-herb">
                  {stats.pinned} pinned
                </span>
              )}
            </div>
          )}
        </section>

        {signedIn && (
          <GroceryTrips
            plannedTotal={stats.total}
            plans={(plans ?? []).map((plan) => ({ id: plan.id, title: plan.title }))}
          />
        )}

        {plans !== null && plans.length > 1 && (
          <label className="mb-4 flex flex-col gap-1 text-sm font-bold">
            <span className="sr-only">Search your plans</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search the board: “adobo”, “week for two”…"
              className="h-11 px-3 text-base font-normal"
            />
          </label>
        )}

        {plans === null ? (
          <ListRowsSkeleton rows={4} />
        ) : plans.length === 0 ? (
          <div className="max-w-xl border-t border-line py-8">
            <p className="text-base font-bold">The kitchen is empty</p>
            <p className="mt-1 text-sm text-mute">
              Make a plan on the home page and hit “Save to my board”. Each note keeps
              its shopping list, budget fit and the pantry you gave it.
            </p>
            <Link
              href="/"
              className="mt-4 inline-flex min-h-11 items-center rounded-full bg-brake px-5 text-sm font-bold text-on-brake transition-opacity hover:opacity-90 active:opacity-70"
            >
              Write my first plan
            </Link>
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-8 text-sm text-mute">
            Nothing on the board matches “{query}”.
          </p>
        ) : (
          <div>
            <ul className="divide-y divide-line border-t border-line">
              {filtered.map((saved) => (
                <li
                  key={saved.id}
                  className={`animate-rise flex items-start gap-3 py-3 ${
                    saved.pinned ? "bg-sun/5" : ""
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h2 className="truncate font-display text-base leading-snug font-semibold">
                        {saved.title}
                      </h2>
                      {saved.pinned && (
                        <span className="shrink-0 text-[10px] font-bold tracking-wide text-sun-deep uppercase">
                          pinned
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-mute">
                      {fmtDate(saved.createdAt)} · {saved.plan.mealPlan.length}{" "}
                      {saved.plan.mealPlan.length === 1 ? "day" : "days"} ·{" "}
                      {saved.plan.shoppingList.length === 0
                        ? "pantry covers it"
                        : `${saved.plan.shoppingList.length} items`}{" "}
                      {saved.plan.shoppingList.length > 0 && (
                        <span className="font-bold text-sun-deep">
                          ~{pesos(saved.plan.financialSummary.totalEstimatedCost)}
                        </span>
                      )}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setOpenId(saved.id)}
                        className="min-h-11 rounded-full bg-paper-deep px-3 text-xs font-bold transition-colors active:opacity-70 hover:text-herb"
                      >
                        Open
                      </button>
                      {signedIn && (
                        <button
                          type="button"
                          onClick={() => {
                            setSharing(saved.id);
                            setShareTitle(saved.title);
                          }}
                          className="min-h-11 rounded-full px-3 text-xs font-bold text-herb transition-colors active:bg-paper-deep"
                        >
                          Share
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          downloadText(
                            `${saved.title.replace(/[^\w-]+/g, "-")}.txt`,
                            planToText(saved),
                          );
                          toast.success("Saved the note as a text file.");
                        }}
                        className="min-h-11 rounded-full px-3 text-xs font-bold text-mute transition-colors active:bg-paper-deep hover:text-ink"
                      >
                        Export
                      </button>
                      {isMine(saved) && (
                      <button
                        type="button"
                        onClick={() => {
                          haptic();
                          const index = (plans ?? []).findIndex((p) => p.id === saved.id);
                          setPlans((cur) => cur?.filter((p) => p.id !== saved.id) ?? null);
                          showUndo(
                            `${saved.title} removed.`,
                            () =>
                              setPlans((cur) => {
                                const list = cur ?? [];
                                const at = Math.max(0, Math.min(index, list.length));
                                return [...list.slice(0, at), saved, ...list.slice(at)];
                              }),
                            async () => {
                              const status = await deletePlan(saved.id);
                              if (status === "queued") {
                                toast("Removed here. The account will catch up when online.");
                              } else {
                                toast.success("Torn off the board.");
                              }
                            },
                          );
                        }}
                        className="min-h-11 rounded-full px-3 text-xs font-bold text-brake transition-colors active:bg-paper-deep"
                      >
                        Delete
                      </button>
                      )}
                    </div>
                  </div>
                  {isMine(saved) && (
                  <button
                    type="button"
                    aria-pressed={Boolean(saved.pinned)}
                    aria-label={saved.pinned ? `Unpin ${saved.title}` : `Pin ${saved.title}`}
                    title={saved.pinned ? "Unpin" : "Pin to top"}
                    onClick={() => void togglePin(saved)}
                    className={`flex size-9 shrink-0 items-center justify-center rounded-full transition-colors active:opacity-70 ${
                      saved.pinned ? "bg-sun text-ink" : "text-mute hover:text-ink"
                    }`}
                  >
                    <Pin
                      className={`size-4 ${saved.pinned ? "" : "-rotate-45 opacity-70"}`}
                      aria-hidden="true"
                      {...(saved.pinned ? { fill: "currentColor" } : {})}
                    />
                  </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {signedIn && <ToTryShelf />}
      </main>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={open.title}
          className="print-plan fixed inset-0 z-50 overflow-y-auto bg-ink/40 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpenId(null);
          }}
        >
          <div className="print-plan-card mx-auto my-6 max-w-3xl px-4">
            <div className="print-hide mb-3 flex flex-wrap items-center justify-between gap-2">
              <div
                className="flex overflow-hidden rounded-full bg-paper-deep"
                role="group"
                aria-label="Plan layout"
              >
                {(
                  [
                    ["days", "Day by day"],
                    ["week", "Week grid"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={view === value}
                    onClick={() => setView(value)}
                    className={`min-h-11 px-4 text-sm font-bold transition-colors ${
                      view === value ? "bg-herb text-paper" : "text-mute hover:text-herb"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-paper-deep px-4 text-sm font-bold active:opacity-70"
                >
                  <Printer className="size-4" aria-hidden="true" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => setCookOpen(true)}
                  className="min-h-11 rounded-full bg-herb px-4 text-sm font-bold text-paper active:opacity-70"
                >
                  Cook mode
                </button>
                <button
                  type="button"
                  onClick={() => setOpenId(null)}
                  className="min-h-11 rounded-full bg-paper-deep px-4 text-sm font-bold active:opacity-70"
                >
                  Close
                </button>
              </div>
            </div>
            {view === "days" ? (
              <PlanView
                plan={open.plan}
                {...(isMine(open) ? { onSwap: swapPlanMeals } : {})}
              />
            ) : (
              <WeekGrid plan={open.plan} />
            )}
          </div>
        </div>
      )}

      {cookOpen && open && (
        <CookMode plan={open.plan} onClose={() => setCookOpen(false)} />
      )}

      {sharing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share plan"
          className="fixed inset-0 z-50 grid place-items-center bg-ink/40 px-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeShare();
          }}
        >
          <div className="animate-pop w-full max-w-sm rounded-2xl border border-line bg-card p-5 shadow-xl">
            <h2 className="font-display text-xl font-semibold">Post to the community board</h2>
            <label className="mt-3 block text-sm font-bold" htmlFor="share-title">
              Title it
            </label>
            <input
              id="share-title"
              type="text"
              value={shareTitle}
              maxLength={80}
              onChange={(e) => setShareTitle(e.target.value)}
              className="mt-1 h-11 w-full px-3 text-base font-normal"
              placeholder="Week of adobo and eggs"
            />
            <fieldset className="mt-4">
              <legend className="text-sm font-bold">Who sees this post</legend>
              <div className="mt-2 flex gap-2">
                <label className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-paper-deep px-3 text-sm font-bold transition-colors has-[:checked]:bg-herb has-[:checked]:text-paper">
                  <input
                    type="radio"
                    name="share-visibility"
                    value="public"
                    checked={shareVisibility === "public"}
                    onChange={() => setShareVisibility("public")}
                    className="size-4 accent-[color:var(--herb)]"
                  />
                  Everyone
                </label>
                <label className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-paper-deep px-3 text-sm font-bold transition-colors has-[:checked]:bg-herb has-[:checked]:text-paper">
                  <input
                    type="radio"
                    name="share-visibility"
                    value="buddies"
                    checked={shareVisibility === "buddies"}
                    onChange={() => setShareVisibility("buddies")}
                    className="size-4 accent-[color:var(--herb)]"
                  />
                  Comares only
                </label>
              </div>
              <p className="mt-1.5 text-xs text-mute">
                Comare-only posts are visible to the cooks who follow you, everyone else
                scrolls right past.
              </p>
            </fieldset>
            <div className="mt-4">
              <label className="text-sm font-bold" htmlFor="share-photo">
                Show the dish (optional)
              </label>
              <input
                id="share-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="mt-1 h-11 w-full rounded-xl border border-line bg-card px-3 py-2 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-paper-deep file:px-3 file:py-1 file:text-sm file:font-bold"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  if (!file) {
                    resetSharePhoto();
                    return;
                  }
                  const problem = photoProblem(file);
                  if (problem) {
                    toast.error(problem);
                    e.target.value = "";
                    return;
                  }
                  if (sharePreview) URL.revokeObjectURL(sharePreview);
                  setSharePhoto(file);
                  setSharePreview(URL.createObjectURL(file));
                }}
              />
              {sharePreview && (
                // Blob preview of a local file, next/image cannot optimise it.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={sharePreview}
                  alt="Photo you picked for this post"
                  className="mt-2 max-h-40 w-full rounded-xl object-cover"
                />
              )}
            </div>
            <fieldset className="mt-4">
              <legend className="text-sm font-bold">Tags (up to {TAG_LIMIT})</legend>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {BOARD_TAGS.map((tag) => {
                  const on = shareTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setShareTags((cur) => {
                          if (cur.includes(tag)) return cur.filter((t) => t !== tag);
                          if (cur.length >= TAG_LIMIT) {
                            toast.error(`Keep it to ${TAG_LIMIT} tags.`);
                            return cur;
                          }
                          return [...cur, tag];
                        });
                      }}
                      className={`min-h-11 rounded-full border px-3 text-xs font-bold transition-colors ${
                        on
                          ? "border-herb bg-herb text-paper"
                          : "border-line bg-card text-mute hover:border-herb hover:text-herb"
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  const saved = plans?.find((p) => p.id === sharing);
                  if (saved && shareTitle.trim().length >= 3) void doShare(saved);
                  else
                    toast.error("Give the post a title of at least 3 characters first.");
                }}
                className="min-h-11 flex-1 rounded-full bg-brake px-4 py-2 text-sm font-bold text-on-brake active:opacity-70"
              >
                Post it
              </button>
              <button
                type="button"
                onClick={closeShare}
                className="min-h-11 rounded-full bg-paper-deep px-4 py-2 text-sm font-bold active:opacity-70"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      <Footer />
    </>
  );
}
