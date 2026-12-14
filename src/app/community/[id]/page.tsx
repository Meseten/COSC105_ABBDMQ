"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import toast from "react-hot-toast";
import { Share2 } from "lucide-react";
import Masthead from "@/components/Masthead";
import { Bar, Circle } from "@/components/PageSkeletons";
import Footer from "@/components/Footer";
import PlanView from "@/components/PlanView";
import { getSignedInUserId, savePlan } from "@/lib/plans";
import { archivePlanToKitchen } from "@/lib/kitchen-sync";
import {
  bumpPostView,
  deleteSharedPlan,
  claimShoppingItem,
  findCooks,
  inviteCollaborator,
  loadCollaborators,
  loadPlanClaims,
  releaseShoppingItem,
  loadOnePublicPlan,
  PlanConflictError,
  removeCollaborator,
  saveCollaboratorNote,
  toggleLike,
  updateSharedMeal,
  updateSharedPlan,
  type CookHit,
  type PlanClaim,
  type PlanCollaborator,
  type PublicPlan,
} from "@/lib/community";
import { BOARD_TAGS, TAG_LIMIT } from "@/lib/tags";
import { fetchProfile, useSession } from "@/lib/auth";
import PostComments from "@/components/PostComments";
import ReportButton from "@/components/ReportButton";
import Avatar from "@/components/Avatar";
import { saveBoard, unsaveBoard, savedPostIds } from "@/lib/saves";
import { shareLink } from "@/lib/share";
import { haptic } from "@/lib/haptics";

export default function SharedPlanPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? "";
  const session = useSession();
  const signedIn = session !== undefined && session !== null && !session.user.is_anonymous;
  const [plan, setPlan] = useState<PublicPlan | null>(null);
  const [missing, setMissing] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  const [canModerate, setCanModerate] = useState(false);
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editVisibility, setEditVisibility] = useState<"public" | "buddies">("public");
  const [editTags, setEditTags] = useState<string[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);
  const [collaborators, setCollaborators] = useState<PlanCollaborator[] | null>(null);
  const [cookTerm, setCookTerm] = useState("");
  const [cookHits, setCookHits] = useState<CookHit[] | null>(null);
  const [searchingCooks, setSearchingCooks] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [seatsLoading, setSeatsLoading] = useState(false);
  const [seatsError, setSeatsError] = useState<string | null>(null);
  const [claims, setClaims] = useState<PlanClaim[]>([]);

  useEffect(() => {
    if (session === undefined || !id) return;
    let alive = true;
    void getSignedInUserId().then(async (uid) => {
      if (!alive) return;
      setUserId(uid);
      const row = await loadOnePublicPlan(id, uid);
      if (!alive) return;
      if (!row) {
        setMissing(true);
        return;
      }
      setPlan(row);
      setEditTitle(row.title);
      setEditVisibility(row.visibility);
      setEditTags(row.tags);
      if (!sessionStorage.getItem(`coci.viewed.${id}`)) {
        sessionStorage.setItem(`coci.viewed.${id}`, "1");
        void bumpPostView(id);
      }
      if (uid) {
        const me = await fetchProfile(uid);
        if (alive) setCanModerate(me?.role === "admin" || me?.role === "moderator");
        setSaved((await savedPostIds([id], uid)).has(id));
      }
    });
    return () => {
      alive = false;
    };
  }, [session, id]);

  const planId = plan?.id ?? "";

  const loadSeats = useCallback(async () => {
    if (!userId || !planId) return;
    setSeatsLoading(true);
    setSeatsError(null);
    try {
      const rows = await loadCollaborators(planId);
      setCollaborators(rows);
      setNoteDraft(rows.find((row) => row.userId === userId)?.note ?? "");
    } catch (err) {
      setCollaborators([]);
      setSeatsError(err instanceof Error ? err.message : "The seats did not load.");
    } finally {
      setSeatsLoading(false);
    }
  }, [userId, planId]);

  useEffect(() => {
    void loadSeats();
  }, [loadSeats]);

  const searchCooks = async () => {
    if (cookTerm.trim().length < 2) {
      toast.error("Type at least two letters of their display name.");
      return;
    }
    setSearchingCooks(true);
    try {
      setCookHits(await findCooks(cookTerm));
    } catch {
      toast.error("Could not search cooks just now.");
    } finally {
      setSearchingCooks(false);
    }
  };

  const invite = async (hit: CookHit) => {
    if (!plan) return;
    setInviteBusy(true);
    try {
      await inviteCollaborator(plan.id, hit.id);
      await loadSeats();
      setCookHits(null);
      setCookTerm("");
      toast.success(`${hit.name} is on this board now.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not invite that cook.");
    } finally {
      setInviteBusy(false);
    }
  };

  const unseat = async (member: PlanCollaborator) => {
    if (!plan) return;
    try {
      await removeCollaborator(plan.id, member.userId);
      setCollaborators((cur) => cur?.filter((row) => row.userId !== member.userId) ?? null);
      toast.success("Removed from the board.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove that cook.");
    }
  };

  useEffect(() => {
    if (!planId || !userId) return;
    let alive = true;
    void loadPlanClaims(planId)
      .then((rows) => {
        if (alive) setClaims(rows);
      })
      .catch(() => {
        if (alive) setClaims([]);
      });
    return () => {
      alive = false;
    };
  }, [planId, userId]);

  const claimLine = async (itemName: string) => {
    if (!plan) return;
    try {
      await claimShoppingItem(plan.id, itemName);
      setClaims(await loadPlanClaims(plan.id));
      toast.success("Line claimed.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not claim that line.");
    }
  };

  const releaseLine = async (itemName: string) => {
    if (!plan) return;
    try {
      await releaseShoppingItem(plan.id, itemName);
      setClaims(await loadPlanClaims(plan.id));
      toast.success("Line released.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not release that line.");
    }
  };

  const mine = collaborators?.find((row) => row.userId === userId) ?? null;
  const seatedIds = new Set((collaborators ?? []).map((row) => row.userId));
  const inviteHits = (cookHits ?? []).filter((hit) => hit.id !== plan?.user_id);

  const saveNote = async () => {
    if (!plan || !mine) return;
    setSavingNote(true);
    try {
      await saveCollaboratorNote(plan.id, noteDraft);
      setCollaborators((cur) =>
        cur?.map((row) =>
          row.userId === mine.userId ? { ...row, note: noteDraft.trim().slice(0, 500) } : row,
        ) ?? null,
      );
      toast.success("Note saved on the board.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the note.");
    } finally {
      setSavingNote(false);
    }
  };

  const router = useRouter();

  const editSharedMeal = async (
    day: number,
    slot: "breakfast" | "lunch" | "dinner",
    patch: { name: string; description: string },
  ) => {
    if (!plan) return;
    try {
      const next = await updateSharedMeal(
        plan.id,
        day,
        slot,
        patch,
        plan.version,
      );
      setPlan({ ...plan, plan: next, version: plan.version + 1 });
      toast.success("Meal saved on the shared board.");
    } catch (err) {
      if (err instanceof PlanConflictError) {
        const fresh = await loadOnePublicPlan(plan.id, userId);
        if (fresh) setPlan(fresh);
      }
      throw err;
    }
  };

  const canEditPlan =
    Boolean(plan) && (userId === plan?.user_id || mine?.role === "editor");

  const like = async () => {
    if (!plan) return;
    if (!signedIn || !userId) {
      toast.error("Sign in to like recipes.");
      return;
    }
    haptic();
    setPlan({ ...plan, liked: !plan.liked, like_count: plan.like_count + (plan.liked ? -1 : 1) });
    try {
      await toggleLike(plan.id, userId, plan.liked);
    } catch {
      toast.error("Could not save the like.");
    }
  };

  if (missing) {
    return (
      <>
        <Masthead />
        <main id="pp-main" className="mx-auto max-w-xl px-5 py-16 text-center">
          <h1 className="font-display text-3xl font-semibold">This post is gone</h1>
          <p className="mt-2 text-sm text-mute">The cook removed it, or the link is wrong.</p>
          <Link
            href="/community"
            className="mt-6 inline-block rounded-sm bg-herb px-5 py-3 text-sm font-bold text-paper"
          >
            Back to the board
          </Link>
        </main>
        <Footer />
      </>
    );
  }

  return (
    <>
      <Masthead />
      <main id="pp-main" className="mx-auto max-w-3xl px-5 sm:px-8">
        {plan === null ? (
          <div aria-busy="true" className="py-8">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <Bar className="h-9 w-2/3 max-w-sm" />
              <Bar className="h-10 w-24 rounded-full" />
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Circle size={28} />
              <Bar className="h-3 w-56 max-w-full" />
            </div>
            <Bar className="mt-4 aspect-[15/8] w-full rounded-sm" />
            <div className="mt-4 flex flex-wrap gap-2">
              <Bar className="h-10 w-24 rounded-sm" />
              <Bar className="h-10 w-28 rounded-sm" />
            </div>
            <div className="mt-6 border-t border-line pt-4">
              <Bar className="h-5 w-28" />
              {[0, 1, 2].map((i) => (
                <div key={i} className="mt-3 rounded-sm border border-line p-3">
                  <Bar className="h-4 w-1/3" />
                  <Bar className="mt-2 h-3 w-4/5" />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <section className="py-8">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h1 className="font-display text-3xl font-semibold">{plan.title}</h1>
              <button
                type="button"
                onClick={() => void like()}
                aria-pressed={plan.liked}
                className={`flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold transition-colors ${
                  plan.liked
                    ? "bg-brake text-on-brake"
                    : "border border-line hover:border-brake hover:text-brake"
                }`}
              >
                {plan.liked ? "Liked" : "Like"} · {plan.like_count}
              </button>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <Avatar name={plan.cook_name} url={plan.cook_avatar} size={28} />
              <p className="text-sm text-mute">
                Shared by {plan.cook_name ?? "a cook"} ·{" "}
                {new Intl.DateTimeFormat("en-PH", { month: "short", day: "numeric" }).format(
                  new Date(plan.created_at),
                )}
                {plan.view_count > 0 && ` · ${plan.view_count} views`}
              </p>
            </div>
            {plan.tags.length > 0 && (
              <p className="mt-2 flex flex-wrap gap-1.5">
                {plan.tags.map((t) => (
                  <Link
                    key={t}
                    href={`/community?tag=${encodeURIComponent(t)}`}
                    className="rounded bg-paper-deep px-2 py-0.5 text-xs font-bold text-mute transition-colors hover:text-herb"
                  >
                    #{t}
                  </Link>
                ))}
              </p>
            )}

            {plan.photo_url && (
              <Image
                src={plan.photo_url}
                alt={`Photo of ${plan.title}`}
                width={1200}
                height={640}
                sizes="(max-width: 768px) 100vw, 768px"
                loading="lazy"
                className="mt-3 block max-h-80 w-full rounded-sm object-cover"
              />
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  const result = await shareLink({
                    title: plan.title,
                    text: `A meal plan from coci: ${plan.title}`,
                    url: window.location.href,
                  });
                  if (result === "copied") toast.success("Link copied. Pass it around.");
                  if (result === "blocked") toast.error("The browser blocked sharing.");
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-sm border border-line px-4 py-2 text-sm font-bold transition-colors hover:border-herb hover:text-herb"
              >
                <Share2 className="size-4" aria-hidden="true" />
                Share
              </button>
              {userId === plan.user_id && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="min-h-10 rounded-sm border border-line px-4 py-2 text-sm font-bold transition-colors hover:border-herb hover:text-herb"
                >
                  Edit my post
                </button>
              )}
              {(userId === plan.user_id || canModerate) && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!confirm("Remove this post from the community board?")) return;
                    haptic();
                    await deleteSharedPlan(plan.id, userId!);
                    toast.success("Post removed.");
                    router.push("/community");
                  }}
                  className="min-h-10 rounded-sm border border-line px-4 py-2 text-sm font-bold text-brake transition-colors hover:border-brake"
                >
                  {userId === plan.user_id ? "Delete my post" : "Moderate: remove post"}
                </button>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {signedIn && (
                <button
                  type="button"
                  onClick={async () => {
                    const saved = await savePlan(plan.plan);
                    let stocked = 0;
                    try {
                      const archived = await archivePlanToKitchen(plan.plan, {
                        stockPantry: false,
                      });
                      stocked = archived.recipesAdded;
                    } catch {
                      // The copy itself succeeded; the kitchen shelves can catch up later.
                    }
                    if (saved.syncStatus === "queued") {
                      toast(
                        `Copied on this device. It will sync when the connection returns.${
                          stocked > 0 ? " Pantry and recipes stocked too." : ""
                        }`,
                      );
                    } else {
                      toast.success(
                        `Copied to your kitchen.${
                          stocked > 0 ? " Pantry and recipes stocked too." : ""
                        }`,
                      );
                    }
                  }}
                  className="min-h-10 rounded-sm border border-herb px-4 py-2 text-sm font-bold text-herb transition-colors hover:bg-herb hover:text-paper"
                >
                  Copy to my kitchen
                </button>
              )}
              {signedIn && userId !== plan.user_id && (
                <button
                  type="button"
                  aria-pressed={saved}
                  onClick={async () => {
                    try {
                      if (saved) {
                        await unsaveBoard(plan.id, userId!);
                        setSaved(false);
                        toast.success("Taken off the shelf.");
                      } else {
                        await saveBoard(plan, userId!);
                        setSaved(true);
                        toast.success("On your want-to-try shelf.");
                      }
                    } catch {
                      toast.error("Could not save that.");
                    }
                  }}
                  className={`min-h-10 rounded-sm px-4 py-2 text-sm font-bold transition-colors ${
                    saved
                      ? "bg-sun text-on-brake"
                      : "border border-line hover:border-sun hover:text-sun-deep"
                  }`}
                >
                  {saved ? "On the shelf" : "Save to try"}
                </button>
              )}
              {signedIn && userId !== plan.user_id && <ReportButton kind="post" id={plan.id} />}
            </div>

            {userId === plan.user_id && (
              <section
                className="mt-6 border-t border-line pt-4"
                aria-label="Group board"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-xl font-semibold">Group board</h2>
                  <span className="text-xs text-mute">
                    {seatsLoading
                      ? "checking seats..."
                      : `${collaborators?.length ?? 0} ${
                          (collaborators?.length ?? 0) === 1 ? "cook seated" : "cooks seated"
                        }`}
                  </span>
                </div>
                <p className="mt-1 text-xs text-mute">
                  Seat cooks you plan with. Each cook can keep a private note on this
                  board. Only you can add or remove seats.
                </p>
                {seatsError ? (
                  <div
                    role="alert"
                    className="mt-3 rounded-sm border border-brake bg-paper-deep px-3 py-2"
                  >
                    <p className="text-sm font-bold text-brake">Could not load the seats</p>
                    <p className="mt-0.5 text-xs text-mute">
                      {seatsError} If this is a new build, apply the database change
                      first.
                    </p>
                    <button
                      type="button"
                      onClick={() => void loadSeats()}
                      className="mt-2 min-h-11 rounded-full border border-line bg-card px-4 text-sm font-bold active:opacity-70"
                    >
                      Try again
                    </button>
                  </div>
                ) : seatsLoading ? (
                  <p role="status" className="mt-3 text-sm text-mute">
                    Checking the seats...
                  </p>
                ) : null}
                <form
                  className="mt-3 flex flex-wrap gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void searchCooks();
                  }}
                >
                  <label className="min-w-0 flex-1 text-sm font-bold">
                    <span className="sr-only">Cook display name</span>
                    <input
                      value={cookTerm}
                      onChange={(e) => setCookTerm(e.target.value)}
                      maxLength={40}
                      placeholder="Find a cook by display name"
                      className="h-11 w-full px-3 text-sm font-normal"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={searchingCooks}
                    className="min-h-11 rounded-full bg-paper-deep px-4 text-sm font-bold active:opacity-70 disabled:opacity-60"
                  >
                    {searchingCooks ? "Searching..." : "Search"}
                  </button>
                </form>
                {cookHits && (
                  <ul className="mt-2 divide-y divide-line border-y border-line">
                    {inviteHits.length === 0 ? (
                      <li className="py-2 text-sm text-mute">
                        No other cook has that display name.
                      </li>
                    ) : (
                      inviteHits.map((hit) => {
                        const seated = seatedIds.has(hit.id);
                        return (
                          <li key={hit.id} className="flex items-center gap-2 py-2">
                            <Avatar name={hit.name} url={hit.avatar} size={26} />
                            <span className="min-w-0 flex-1 truncate text-sm font-bold">
                              {hit.name}
                            </span>
                            <button
                              type="button"
                              disabled={inviteBusy || seated}
                              onClick={() => void invite(hit)}
                              className="min-h-11 rounded-full bg-herb px-4 text-xs font-bold text-paper active:opacity-70 disabled:opacity-60"
                            >
                              {seated ? "Seated" : "Invite"}
                            </button>
                          </li>
                        );
                      })
                    )}
                  </ul>
                )}
                {collaborators && collaborators.length > 0 && (
                  <ul className="mt-3 divide-y divide-line border-t border-line">
                    {collaborators.map((member) => (
                      <li key={member.userId} className="flex flex-wrap items-center gap-2 py-2">
                        <Avatar name={member.name ?? "A cook"} url={member.avatar} size={26} />
                        <span className="min-w-0 flex-1 truncate text-sm font-bold">
                          {member.name ?? "A cook"}
                        </span>
                        <button
                          type="button"
                          onClick={() => void unseat(member)}
                          className="min-h-11 rounded-full px-4 text-xs font-bold text-brake active:opacity-70"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {userId !== plan.user_id && mine && (
              <section
                className="mt-6 border-t border-line pt-4"
                aria-label="Your note on this group board"
              >
                <h2 className="font-display text-xl font-semibold">Your note on this board</h2>
                <p className="mt-1 text-xs text-mute">
                  Private to you and the cook who shared the board. Use it for swaps or
                  who buys what.
                </p>
                <textarea
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  maxLength={500}
                  rows={3}
                  className="mt-2 w-full px-3 py-2 text-base"
                  placeholder="I can bring the garlic and rice."
                />
                <button
                  type="button"
                  onClick={() => void saveNote()}
                  disabled={savingNote}
                  className="mt-2 min-h-11 rounded-full bg-herb px-4 text-sm font-bold text-paper active:opacity-70 disabled:opacity-60"
                >
                  {savingNote ? "Saving..." : "Save note"}
                </button>
              </section>
            )}

            {canEditPlan && plan.plan.shoppingList.length > 0 && (
              <section
                className="mt-6 border-t border-line pt-4"
                aria-label="Who buys what"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="font-display text-xl font-semibold">Who buys what</h2>
                  <span className="text-xs text-mute">{claims.length} claimed</span>
                </div>
                <p className="mt-1 text-xs text-mute">
                  Claim a market line so two cooks do not buy the same thing. The plan
                  owner can release any claim.
                </p>
                <ul className="mt-3 divide-y divide-line border-t border-line">
                  {plan.plan.shoppingList.map((item) => {
                    const claim = claims.find((row) => row.itemName === item.itemName);
                    const canRelease =
                      claim && (claim.userId === userId || plan.user_id === userId);
                    return (
                      <li
                        key={item.itemName}
                        className="flex flex-wrap items-center gap-2 py-2"
                      >
                        <span className="min-w-0 flex-1 truncate text-sm font-bold">
                          {item.itemName}
                        </span>
                        {claim ? (
                          <>
                            <span className="text-xs text-mute">{claim.name}</span>
                            {canRelease && (
                              <button
                                type="button"
                                onClick={() => void releaseLine(item.itemName)}
                                className="min-h-11 rounded-full border border-line px-4 text-xs font-bold text-mute active:opacity-70"
                              >
                                Release
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void claimLine(item.itemName)}
                            className="min-h-11 rounded-full bg-paper-deep px-4 text-xs font-bold text-ink-soft active:opacity-70"
                          >
                            I will buy this
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            <div className="mt-6">
              <PlanView
                plan={plan.plan}
                {...(canEditPlan ? { onEditMeal: editSharedMeal } : {})}
              />
            </div>

            <PostComments postId={plan.id} />
          </section>
        )}

        {plan && editing && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Edit your post"
            className="fixed inset-0 z-50 grid place-items-center bg-ink/40 px-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setEditing(false);
            }}
          >
            <div className="index-card animate-pop w-full max-w-sm p-5">
              <h2 className="font-display text-xl font-semibold">Edit your post</h2>
              <label className="mt-3 block text-sm font-bold" htmlFor="edit-title">
                Title
              </label>
              <input
                id="edit-title"
                type="text"
                maxLength={80}
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="mt-1 h-11 w-full px-3 text-base font-normal"
              />
              <fieldset className="mt-4">
                <legend className="text-sm font-bold">Who sees this post</legend>
                <div className="mt-2 flex gap-2">
                  {(
                    [
                      ["public", "Everyone"],
                      ["buddies", "Comares only"],
                    ] as const
                  ).map(([value, label]) => (
                    <label
                      key={value}
                      className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-sm border px-3 text-sm font-bold has-[:checked]:border-herb has-[:checked]:bg-paper-deep"
                    >
                      <input
                        type="radio"
                        name="edit-visibility"
                        checked={editVisibility === value}
                        onChange={() => setEditVisibility(value)}
                        className="size-4 accent-[color:var(--herb)]"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset className="mt-4">
                <legend className="text-sm font-bold">Tags (up to {TAG_LIMIT})</legend>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {BOARD_TAGS.map((t) => {
                    const on = editTags.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setEditTags((cur) => {
                            if (cur.includes(t)) return cur.filter((x) => x !== t);
                            if (cur.length >= TAG_LIMIT) {
                              toast.error(`Keep it to ${TAG_LIMIT} tags.`);
                              return cur;
                            }
                            return [...cur, t];
                          })
                        }
                        className={`min-h-9 rounded-full border px-3 text-xs font-bold transition-colors ${
                          on
                            ? "border-herb bg-herb text-paper"
                            : "border-line bg-card text-mute hover:border-herb hover:text-herb"
                        }`}
                      >
                        #{t}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
              {plan.photo_url && (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await updateSharedPlan(plan.id, { photo_url: null });
                      setPlan({ ...plan, photo_url: null });
                      toast.success("Photo taken off.");
                    } catch {
                      toast.error("Could not remove the photo.");
                    }
                  }}
                  className="mt-4 min-h-10 rounded-sm border border-line px-3 text-sm font-bold text-mute transition-colors hover:border-brake hover:text-brake"
                >
                  Remove the photo
                </button>
              )}
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={async () => {
                    setSavingEdit(true);
                    try {
                      await updateSharedPlan(plan.id, {
                        title: editTitle,
                        visibility: editVisibility,
                        tags: editTags,
                      });
                      setPlan({
                        ...plan,
                        title: editTitle.trim(),
                        visibility: editVisibility,
                        tags: editTags,
                      });
                      setEditing(false);
                      toast.success("Post updated.");
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : "Could not save that.");
                    } finally {
                      setSavingEdit(false);
                    }
                  }}
                  className="min-h-11 flex-1 rounded-sm bg-brake px-4 text-sm font-bold text-on-brake disabled:opacity-60"
                >
                  {savingEdit ? "Saving..." : "Save changes"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="min-h-11 rounded-sm border border-line px-4 text-sm font-bold"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
