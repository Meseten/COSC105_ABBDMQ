"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import toast from "react-hot-toast";
import Masthead from "@/components/Masthead";
import BackButton from "@/components/BackButton";
import Footer from "@/components/Footer";
import { db } from "@/lib/db";
import { clearPageCache, signOut, useProfile, useSession } from "@/lib/auth";
import { clearLocalKitchen } from "@/lib/migrate-guest";
import { setAvatar, clearAvatar } from "@/lib/avatar";
import Avatar from "@/components/Avatar";
import { BookOpen, Lock } from "lucide-react";
import PasswordInput from "@/components/PasswordInput";
import { PASSWORD_HINT, friendlyPasswordError, passwordProblem } from "@/lib/password";
import Link from "next/link";
import {
  disablePush,
  enablePush,
  hasPushSubscription,
  pushConfigured,
  pushSupported,
} from "@/lib/push";
import { loadBlockedCooks, unblockUser, type BlockedCook } from "@/lib/blocks";
import LanguagePicker from "@/components/LanguagePicker";
import HouseholdCard from "@/components/HouseholdCard";
import { SettingsSkeleton } from "@/components/PageSkeletons";

/** Reads the current look: stored pick, or system when nothing chose yet. */
type ThemeChoice = "system" | "light" | "dark";

function readThemeChoice(): ThemeChoice {
  try {
    const t = localStorage.getItem("pantrypal.theme");
    if (t === "light" || t === "dark") return t;
  } catch {
    /* private mode keeps the system default */
  }
  return "system";
}

function applyThemeChoice(choice: ThemeChoice): void {
  try {
    if (choice === "system") localStorage.removeItem("pantrypal.theme");
    else localStorage.setItem("pantrypal.theme", choice);
  } catch {
    /* the attribute below still rules this visit */
  }
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const resolved = choice === "system" ? (systemDark ? "dark" : "light") : choice;
  document.documentElement.setAttribute("data-theme", resolved);
  if (choice === "system") document.documentElement.removeAttribute("data-theme");
}

export default function SettingsPage() {
  const session = useSession();
  const { profile, refresh } = useProfile();
  const router = useRouter();
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [privacy, setPrivacy] = useState(false);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [savingEmail, setSavingEmail] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);

  // appearance
  const [theme, setTheme] = useState<ThemeChoice>("system");
  // planner defaults
  const [household, setHousehold] = useState("");
  const [budget, setBudget] = useState("");
  const [savingKitchen, setSavingKitchen] = useState(false);
  // the bell
  const [bell, setBell] = useState({ follows: true, likes: true, comments: true, saves: true });
  const [savingBell, setSavingBell] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushOn, setPushOn] = useState(false);
  const [blockedCooks, setBlockedCooks] = useState<BlockedCook[]>([]);

  const signedIn = session !== undefined && session !== null && !session.user.is_anonymous;
  const isAnonSession = session !== undefined && session !== null && session.user.is_anonymous;
  const signedInId = signedIn ? session?.user?.id ?? null : null;

  useEffect(() => {
    if (profile) {
      setName(profile.display_name);
      setBio(profile.bio);
      setPrivacy(profile.is_private);
      setHousehold(profile.default_household ? String(profile.default_household) : "");
      setBudget(
        profile.default_budget !== null && profile.default_budget !== undefined
          ? String(profile.default_budget)
          : "",
      );
      setBell({
        follows: profile.notif_follows,
        likes: profile.notif_likes,
        comments: profile.notif_comments,
        saves: profile.notif_saves,
      });
    }
  }, [profile]);

  useEffect(() => {
    setTheme(readThemeChoice());
  }, []);

  useEffect(() => {
    let alive = true;
    void hasPushSubscription().then((on) => {
      if (alive) setPushOn(on);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!signedInId) {
      setBlockedCooks([]);
      return;
    }
    let alive = true;
    void loadBlockedCooks(signedInId).then((rows) => {
      if (alive) setBlockedCooks(rows);
    });
    return () => {
      alive = false;
    };
  }, [signedInId]);

  if (session === undefined) {
    return (
      <>
        <SettingsSkeleton />
        <Footer />
      </>
    );
  }

  if (!signedIn) {
    return (
      <>
        <Masthead />
        <main id="pp-main" className="mx-auto max-w-xl px-5 py-16 text-center">
          <h1 className="font-display text-3xl font-semibold">
            {isAnonSession ? "Using coci without an account" : "Not signed in"}
          </h1>
          <p className="mt-2 text-sm text-mute">
            Account settings (name, password, data copy, deletion) belong to a
            signed-in account. Your saved plans still live on this device.
          </p>
          <button
            type="button"
            onClick={async () => {
              await signOut();
              router.push("/login");
            }}
            className="mt-6 inline-flex min-h-11 items-center rounded-full bg-herb px-5 text-sm font-bold text-paper active:opacity-70"
          >
            {isAnonSession ? "Switch to a real account" : "Sign in"}
          </button>
          <div className="mt-8 text-left">
            <LanguagePicker />
          </div>
        </main>
        <Footer />
      </>
    );
  }

  const uploadAvatar = async (file: File) => {
    setSavingAvatar(true);
    try {
      const sb = db();
      if (!sb) throw new Error("Storage not configured.");
      const uid = (await sb.auth.getUser()).data.user?.id;
      if (!uid) throw new Error("No signed-in user.");
      await setAvatar(uid, file);
      await refresh();
      toast.success("Photo updated. It shows on your boards now.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not upload the photo.");
    } finally {
      setSavingAvatar(false);
    }
  };

  const removeAvatar = async () => {
    setSavingAvatar(true);
    try {
      const sb = db();
      if (!sb) throw new Error("Storage not configured.");
      const uid = (await sb.auth.getUser()).data.user?.id;
      if (!uid) throw new Error("No signed-in user.");
      await clearAvatar(uid, profile?.avatar_url ?? null);
      await refresh();
      toast.success("Photo removed.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove the photo.");
    } finally {
      setSavingAvatar(false);
    }
  };

  const savePrivacy = async (nextPrivate: boolean, nextBio: string) => {
    setSavingPrivacy(true);
    try {
      const sb = db();
      if (!sb) throw new Error("Storage not configured.");
      const { error } = await sb
        .from("profiles")
        .update({ is_private: nextPrivate, bio: nextBio.trim().slice(0, 200) })
        .eq("id", (await sb.auth.getUser()).data.user?.id ?? "");
      if (error) throw error;
      await refresh();
      toast.success(
        nextPrivate
          ? "Your kitchen is private. Only your comares sees your boards."
          : "Your kitchen is open to everyone now.",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update privacy.");
    } finally {
      setSavingPrivacy(false);
    }
  };

  const saveKitchen = async () => {
    setSavingKitchen(true);
    try {
      const sb = db();
      if (!sb) throw new Error("Storage not configured.");
      const people = parseInt(household, 10);
      const total = parseFloat(budget);
      const { error } = await sb
        .from("profiles")
        .update({
          default_household:
            Number.isFinite(people) && people >= 1 && people <= 12 ? people : null,
          default_budget:
            Number.isFinite(total) && total >= 0 ? Number(total.toFixed(2)) : null,
        })
        .eq("id", (await sb.auth.getUser()).data.user?.id ?? "");
      if (error) throw error;
      await refresh();
      toast.success("Kitchen defaults set. The planner greets you with them.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the defaults.");
    } finally {
      setSavingKitchen(false);
    }
  };

  const saveBell = async () => {
    setSavingBell(true);
    try {
      const sb = db();
      if (!sb) throw new Error("Storage not configured.");
      const { error } = await sb
        .from("profiles")
        .update({
          notif_follows: bell.follows,
          notif_likes: bell.likes,
          notif_comments: bell.comments,
          notif_saves: bell.saves,
        })
        .eq("id", (await sb.auth.getUser()).data.user?.id ?? "");
      if (error) throw error;
      await refresh();
      toast.success("Bell settings kept.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save the bell.");
    } finally {
      setSavingBell(false);
    }
  };

  const saveName = async () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      toast.error("Names need at least 2 characters.");
      return;
    }
    setSavingName(true);
    try {
      const sb = db();
      if (!sb) throw new Error("Storage not configured.");
      const { error } = await sb.rpc("update_display_name", { p_name: trimmed });
      if (error) throw error;
      await refresh();
      toast.success("Name updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not rename.");
    } finally {
      setSavingName(false);
    }
  };

  const changePassword = async () => {
    const problem = passwordProblem(newPassword);
    if (problem) {
      toast.error(problem);
      return;
    }
    setSavingPassword(true);
    try {
      const sb = db();
      if (!sb) throw new Error("Storage not configured.");
      const { error } = await sb.auth.updateUser({ password: newPassword });
      if (error) throw error;
      // A password change should end sessions that may hold the old secret.
      const { error: revokeError } = await sb.auth.signOut({ scope: "others" });
      setNewPassword("");
      if (revokeError) {
        toast.success(
          "Password changed, but other devices could not be signed out. Use Sessions below.",
        );
      } else {
        toast.success("Password changed. Other devices signed out; this one stays in.");
      }
    } catch (err) {
      const friendly =
        err instanceof Error ? friendlyPasswordError(err.message) : null;
      toast.error(
        friendly ?? (err instanceof Error ? err.message : "Could not change password."),
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const changeEmail = async () => {
    const next = newEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) {
      toast.error("Type a complete email address.");
      return;
    }
    if (next === (session?.user?.email ?? "").toLowerCase()) {
      toast.error("That is already the email on this account.");
      return;
    }
    setSavingEmail(true);
    try {
      const sb = db();
      if (!sb) throw new Error("Storage not configured.");
      // With Supabase's Secure email change on, both the old and new address
      // receive a confirmation link. The address only changes after both open.
      const { error } = await sb.auth.updateUser(
        { email: next },
        { emailRedirectTo: `${window.location.origin}/auth/callback` },
      );
      if (error) throw error;
      setNewEmail("");
      toast.success("Confirmation sent to both addresses. Open both links to finish.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start the email change.");
    } finally {
      setSavingEmail(false);
    }
  };

  const exportData = async () => {
    try {
      const sb = db();
      if (!sb) throw new Error("Storage not configured.");
      const userId = (await sb.auth.getUser()).data.user?.id;
      if (!userId) throw new Error("No signed-in user.");
      const [
        profileResult,
        plans,
        pantry,
        recipes,
        posts,
        comments,
        follows,
        notifications,
        shelves,
      ] = await Promise.all([
        sb.from("profiles").select("*").eq("id", userId).maybeSingle(),
        sb.from("meal_plans").select("id, title, created_at, pinned, data").eq("user_id", userId),
        sb.from("pantry_items").select("id, name, quantity, category, created_at").eq("user_id", userId),
        sb.from("personal_recipes").select("id, title, minutes, category, ingredients, steps, favorite, created_at").eq("user_id", userId),
        sb.from("shared_plans").select("id, title, plan, tags, visibility, created_at").eq("user_id", userId),
        sb.from("post_comments").select("id, post_id, body, created_at").eq("user_id", userId),
        sb
          .from("follows")
          .select("follower_id, following_id, created_at")
          .or(`follower_id.eq.${userId},following_id.eq.${userId}`),
        sb
          .from("notifications")
          .select("id, kind, actor_id, post_id, is_read, created_at")
          .eq("user_id", userId),
        sb.from("board_saves").select("post_id, created_at").eq("user_id", userId),
      ]);
      // A portability export must not quietly omit a table just because one
      // request failed. Report the failure instead of handing over a partial file.
      if (profileResult.error) throw profileResult.error;
      for (const result of [plans, pantry, recipes, posts, comments, follows, notifications, shelves]) {
        if (result.error) throw result.error;
      }
      const blob = new Blob(
        [
          JSON.stringify(
            {
              exportedAt: new Date().toISOString(),
              profile: profileResult.data,
              plans: plans.data ?? [],
              pantry: pantry.data ?? [],
              recipes: recipes.data ?? [],
              posts: posts.data ?? [],
              comments: comments.data ?? [],
              follows: follows.data ?? [],
              notifications: notifications.data ?? [],
              savedBoards: shelves.data ?? [],
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "pantrypal-my-data.json";
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Data copy downloaded (JSON).");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not export data.");
    }
  };

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      const sb = db();
      if (!sb) throw new Error("Storage not configured.");
      // Remove uploaded photos before the account row (and its token) goes.
      const uid = session?.user?.id;
      if (uid) {
        try {
          const { data: files } = await sb.storage.from("coci-photos").list(uid);
          if (files?.length) {
            await sb.storage
              .from("coci-photos")
              .remove(files.map((file) => `${uid}/${file.name}`));
          }
        } catch {
          // A storage hiccup must not block the erasure request.
        }
      }
      const { error } = await sb.rpc("delete_my_account");
      if (error) throw error;
      await sb.auth.signOut();
      clearLocalKitchen();
      clearPageCache();
      router.push("/");
      toast.success("Account and all data erased.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete the account.");
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <>
      <Masthead />
      <main id="pp-main" className="mx-auto max-w-2xl px-5 sm:px-8">
        <BackButton fallbackHref="/" label="Back to the planner" />
        <section className="pt-6 pb-4">
          <h1 className="font-display text-[2rem] leading-tight font-semibold">
            Account settings
          </h1>
          <p className="mt-0.5 text-sm text-mute">{session?.user?.email}</p>
          <Link
            href="/guide"
            className="mt-4 flex items-center gap-3 rounded-sm border border-line bg-card px-4 py-3 transition-colors active:opacity-70 hover:border-herb"
          >
            <BookOpen className="size-5 shrink-0 text-herb" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold">How to use coci</span>
              <span className="mt-0.5 block text-xs text-mute">
                Pantry, plans, groceries, recipes and what the peso estimates mean.
              </span>
            </span>
          </Link>
        </section>

        <section className="border-t border-line py-5">
          <h2 className="text-base font-bold">Cook name</h2>
          <p className="mt-0.5 text-sm text-mute">
            Shown on the community board and the top-cooks list.
          </p>
          <label className="mt-3 block text-sm font-bold" htmlFor="display-name">
            Display name
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id="display-name"
              type="text"
              value={name}
              maxLength={40}
              autoComplete="nickname"
              onChange={(e) => setName(e.target.value)}
              className="h-11 min-w-0 flex-1 px-3 text-base font-normal"
            />
            <button
              type="button"
              onClick={() => void saveName()}
              disabled={savingName}
              className="min-h-11 rounded-full bg-herb px-5 text-sm font-bold text-paper transition-opacity hover:opacity-90 active:opacity-70 disabled:opacity-60"
            >
              Save
            </button>
          </div>
        </section>

        {profile && (
          <section className="border-t border-line py-5">
            <h2 className="text-base font-bold">Your photo</h2>
            <p className="mt-0.5 text-sm text-mute">
              Shown next to your boards, chikas and comments. A square photo works best.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Avatar name={profile.display_name} url={profile.avatar_url} size={64} />
              <label className="min-h-11 cursor-pointer rounded-full bg-paper-deep px-5 py-3 text-sm font-bold transition-colors active:opacity-70 hover:text-herb">
                <input
                  type="file"
                  aria-label="Profile photo"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void uploadAvatar(file);
                    e.target.value = "";
                  }}
                />
                {savingAvatar ? "Working..." : profile.avatar_url ? "Change photo" : "Upload a photo"}
              </label>
              {profile.avatar_url && (
                <button
                  type="button"
                  onClick={() => void removeAvatar()}
                  disabled={savingAvatar}
                  className="min-h-11 rounded-full px-4 text-sm font-bold text-mute transition-colors active:opacity-70 hover:text-brake disabled:opacity-60"
                >
                  Remove photo
                </button>
              )}
            </div>
          </section>
        )}

        <HouseholdCard />

        <section className="border-t border-line py-5">
          <h2 className="text-base font-bold">Privacy</h2>
          <p className="mt-0.5 text-sm text-mute">
            Decide who can read your boards on the community page and how you introduce
            yourself.
          </p>
          <label className="mt-3 flex items-start gap-3">
            <input
              type="checkbox"
              checked={privacy}
              onChange={(e) => setPrivacy(e.target.checked)}
              className="mt-1 size-5 accent-[color:var(--herb)]"
            />
            <span>
              <span className="flex items-center gap-1.5 text-sm font-bold">
                <Lock className="size-4" aria-hidden="true" /> Private kitchen
              </span>
              <span className="mt-0.5 block text-xs text-mute">
                When on, only people who follow you see your shared boards. Everything else
                (plans, groceries, chat) stays yours alone in both modes.
              </span>
            </span>
          </label>
          <label className="mt-4 block text-sm font-bold" htmlFor="cook-bio">
            Kitchen bio (shown as your line on your comares page)
          </label>
          <textarea
            id="cook-bio"
            value={bio}
            maxLength={200}
            rows={2}
            onChange={(e) => setBio(e.target.value)}
            autoComplete="off"
            placeholder="Ulam of the week enthusiast, budget cooker."
            className="mt-1 min-h-16 w-full px-3 py-2 text-base font-normal"
          />
          <button
            type="button"
            onClick={() => void savePrivacy(privacy, bio)}
            disabled={savingPrivacy}
            className="mt-3 min-h-11 rounded-full bg-herb px-5 text-sm font-bold text-paper transition-opacity hover:opacity-90 active:opacity-70 disabled:opacity-60"
          >
            Save privacy
          </button>
        </section>

        <section className="border-t border-line py-5">
          <h2 className="text-base font-bold">Appearance</h2>
          <p className="mt-0.5 text-sm text-mute">
            The app follows your system by default. Tie it down here.
          </p>
          <fieldset className="mt-3">
            <legend className="sr-only">Theme</legend>
            <div className="flex flex-wrap gap-2">
              {([
                ["system", "Follow the system"],
                ["light", "Light table"],
                ["dark", "Dark night market"],
              ] as [ThemeChoice, string][]).map(([value, label]) => (
                <label
                  key={value}
                  className="flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-paper-deep px-3.5 text-sm font-bold transition-colors has-[:checked]:bg-herb has-[:checked]:text-paper"
                >
                  <input
                    type="radio"
                    name="appearance"
                    checked={theme === value}
                    onChange={() => {
                      setTheme(value);
                      applyThemeChoice(value);
                    }}
                    className="size-4 accent-[color:var(--herb)]"
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
        </section>

        <LanguagePicker />

        <section className="border-t border-line py-5">
          <h2 className="text-base font-bold">Kitchen preferences</h2>
          <p className="mt-0.5 text-sm text-mute">
            Greet every plan with your usual number of plates and weekly budget.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-bold" htmlFor="default-household">
              Plates at the table
              <input
                id="default-household"
                type="number"
                min={1}
                max={12}
                inputMode="numeric"
                autoComplete="off"
                value={household}
                onChange={(e) => setHousehold(e.target.value)}
                placeholder="2"
                className="mt-1 h-11 w-full px-3 text-base font-normal"
              />
            </label>
            <label className="block text-sm font-bold" htmlFor="default-budget">
              Weekly budget (₱, empty to skip)
              <input
                id="default-budget"
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                autoComplete="off"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="2500"
                className="mt-1 h-11 w-full px-3 text-base font-normal"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={() => void saveKitchen()}
            disabled={savingKitchen}
            className="mt-3 min-h-11 rounded-full bg-herb px-5 text-sm font-bold text-paper transition-opacity hover:opacity-90 active:opacity-70 disabled:opacity-60"
          >
            Save kitchen defaults
          </button>
        </section>

        <section className="border-t border-line py-5">
          <h2 className="text-base font-bold">Your bell</h2>
          <p className="mt-0.5 text-sm text-mute">
            Choose what still rings. The bell never pings you for your own moves.
          </p>
          <div className="mt-3 grid gap-2">
            {(
              [
                ["follows", "Someone follows me"],
                ["likes", "Someone taps the heart on my board"],
                ["comments", "Someone drops a chika on my board"],
                ["saves", "Someone shelves my board to try"],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl bg-paper-deep px-3.5 text-sm font-bold transition-colors has-[:checked]:ring-2 has-[:checked]:ring-herb"
              >
                <input
                  type="checkbox"
                  checked={bell[key]}
                  onChange={(e) => setBell((b) => ({ ...b, [key]: e.target.checked }))}
                  className="size-4 accent-[color:var(--herb)]"
                />
                {label}
              </label>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void saveBell()}
            disabled={savingBell}
            className="mt-3 min-h-11 rounded-full bg-herb px-5 text-sm font-bold text-paper transition-opacity hover:opacity-90 active:opacity-70 disabled:opacity-60"
          >
            Save bell settings
          </button>
        </section>

        <section className="border-t border-line py-5">
          <h2 className="text-base font-bold">Push notifications</h2>
          <p className="mt-0.5 text-sm text-mute">
            Pings for your bell even when coci is closed. The browser asks for
            permission first, and the endpoint belongs to this device.
          </p>
          {!pushConfigured() ? (
            <p className="mt-3 rounded-xl bg-paper-deep px-3.5 py-3 text-sm text-mute">
              Push needs a VAPID public key on the server
              (<code>NEXT_PUBLIC_VAPID_PUBLIC_KEY</code>) plus the private key and
              notification webhook described in the README. Until those are set, the
              bell stays in-app only.
            </p>
          ) : !pushSupported() ? (
            <p className="mt-3 rounded-xl bg-paper-deep px-3.5 py-3 text-sm text-mute">
              This browser does not support web push.
            </p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={pushBusy || pushOn}
                onClick={async () => {
                  setPushBusy(true);
                  const result = await enablePush();
                  setPushBusy(false);
                  if (result === "ok") {
                    setPushOn(true);
                    toast.success("Push is on for this device.");
                  } else if (result === "denied") {
                    toast.error("The browser denied notifications.");
                  } else if (result === "unconfigured") {
                    toast.error("Push is not configured on this server.");
                  } else {
                    toast.error("Could not turn on push.");
                  }
                }}
                className="min-h-11 rounded-full bg-herb px-5 text-sm font-bold text-paper active:opacity-70 disabled:opacity-60"
              >
                {pushOn ? "Push is on" : "Turn on push"}
              </button>
              <button
                type="button"
                disabled={pushBusy || !pushOn}
                onClick={async () => {
                  setPushBusy(true);
                  const result = await disablePush();
                  setPushBusy(false);
                  if (result === "ok") {
                    setPushOn(false);
                    toast.success("Push is off for this device.");
                  } else {
                    toast.error("Could not turn off push.");
                  }
                }}
                className="min-h-11 rounded-full bg-paper-deep px-5 text-sm font-bold active:opacity-70 disabled:opacity-60"
              >
                Turn off
              </button>
            </div>
          )}
        </section>

        <section className="border-t border-line py-5">
          <h2 className="text-base font-bold">Password</h2>
          <label className="mt-3 block text-sm font-bold" htmlFor="new-password">
            New password
          </label>
          <div className="mt-1 flex gap-2">
            <PasswordInput
              id="new-password"
              value={newPassword}
              minLength={8}
              autoComplete="new-password"
              onChange={setNewPassword}
              placeholder="At least 8 characters"
              className="h-11 min-w-0 flex-1 px-3 pr-10 text-base font-normal"
            />
            <button
              type="button"
              onClick={() => void changePassword()}
              disabled={savingPassword || newPassword.length < 8}
              className="min-h-11 rounded-full bg-paper-deep px-5 text-sm font-bold transition-colors active:opacity-70 hover:text-herb disabled:opacity-60"
            >
              Change
            </button>
          </div>
          <p className="mt-1.5 text-xs text-mute">{PASSWORD_HINT}</p>
        </section>

        <section className="border-t border-line py-5">
          <h2 className="text-base font-bold">Email address</h2>
          <p className="mt-0.5 text-sm text-mute">
            Now: <span className="font-bold">{session?.user?.email}</span>
          </p>
          <p className="mt-1 text-sm text-mute">
            Supabase sends a confirmation to both the current and the new address. The
            change completes only after both links are opened.
          </p>
          <label className="mt-3 block text-sm font-bold" htmlFor="new-email">
            New email
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id="new-email"
              type="email"
              value={newEmail}
              autoComplete="email"
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="new@example.com"
              className="h-11 min-w-0 flex-1 px-3 text-base font-normal"
            />
            <button
              type="button"
              onClick={() => void changeEmail()}
              disabled={savingEmail || !newEmail.trim()}
              className="min-h-11 rounded-full bg-paper-deep px-5 text-sm font-bold transition-colors active:opacity-70 hover:text-herb disabled:opacity-60"
            >
              {savingEmail ? "Sending..." : "Send confirmation"}
            </button>
          </div>
        </section>

        <section className="border-t border-line py-5">
          <h2 className="text-base font-bold">Your data</h2>
          <p className="mt-0.5 text-sm text-mute">
            Your privacy note (Section 8) promises a copy of your data: here it is as
            one JSON file: profile, plans, pantry, recipes, board posts, comments,
            follows, notifications and saved boards.
          </p>
          <button
            type="button"
            onClick={() => void exportData()}
            className="mt-3 min-h-11 rounded-full bg-paper-deep px-5 text-sm font-bold transition-colors active:opacity-70 hover:text-herb"
          >
            Download my data
          </button>
        </section>

        <section className="border-t border-line py-5">
          <h2 className="text-base font-bold">Blocked cooks</h2>
          <p className="mt-0.5 text-sm text-mute">
            Blocked cooks disappear from your community board, comments, chat and follow
            suggestions. Unblock them here whenever you change your mind.
          </p>
          {blockedCooks.length === 0 ? (
            <p className="mt-3 rounded-xl bg-paper-deep px-3.5 py-3 text-sm text-mute">
              You have not blocked anyone.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {blockedCooks.map((cook) => (
                <li key={cook.id} className="flex items-center gap-3 py-2.5">
                  <Avatar name={cook.display_name} url={cook.avatar_url} size={36} />
                  <span className="min-w-0 flex-1 truncate text-sm font-bold">
                    {cook.display_name}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!signedInId) return;
                      try {
                        await unblockUser(signedInId, cook.id);
                        setBlockedCooks((rows) => rows.filter((r) => r.id !== cook.id));
                        toast.success("Unblocked.");
                      } catch (err) {
                        toast.error(
                          err instanceof Error ? err.message : "Could not unblock that cook.",
                        );
                      }
                    }}
                    className="min-h-9 shrink-0 rounded-full bg-paper-deep px-3 text-xs font-bold text-mute transition-colors hover:text-herb active:opacity-70"
                  >
                    Unblock
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="border-t border-line py-5">
          <h2 className="text-base font-bold">Sessions</h2>
          <p className="mt-0.5 text-sm text-mute">
            Signed in on a shared computer? Sign out the other devices but keep this one,
            or end every session including this one.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={async () => {
                const sb = db();
                if (!sb) return;
                const { error } = await sb.auth.signOut({ scope: "others" });
                if (error) {
                  toast.error("Could not sign out the other devices.");
                  return;
                }
                toast.success("Other devices signed out. This one is still in.");
              }}
              className="min-h-11 rounded-full bg-paper-deep px-5 text-sm font-bold transition-colors active:opacity-70 hover:text-herb"
            >
              Sign out other devices
            </button>
            <button
              type="button"
              onClick={async () => {
                const sb = db();
                await sb?.auth.signOut({ scope: "global" });
                clearLocalKitchen();
                clearPageCache();
                router.push("/");
                toast.success("Signed out everywhere.");
              }}
              className="min-h-11 rounded-full bg-paper-deep px-5 text-sm font-bold transition-colors active:opacity-70 hover:text-brake"
            >
              Sign out everywhere
            </button>
          </div>
        </section>

        <section className="border-t border-line pt-5 pb-12">
          <h2 className="text-base font-bold text-brake">Danger zone</h2>
          <p className="mt-0.5 text-sm text-mute">
            Under RA 10173 you may have your data erased. This button does it now:
            profile, plans, shared posts, comments, likes, saved boards, pantry,
            recipes, push subscriptions, chats and uploaded photos. It cannot be
            undone, so download your data first.
          </p>
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="mt-3 min-h-11 rounded-full border border-brake px-5 text-sm font-bold text-brake transition-colors active:opacity-70 hover:bg-brake hover:text-on-brake"
            >
              Delete my account
            </button>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void deleteAccount()}
                disabled={deleting}
                className="min-h-11 rounded-full bg-brake px-5 text-sm font-bold text-on-brake active:opacity-70 disabled:opacity-60"
              >
                Yes, erase everything
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-11 rounded-full bg-paper-deep px-5 text-sm font-bold active:opacity-70"
              >
                Keep my account
              </button>
            </div>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
