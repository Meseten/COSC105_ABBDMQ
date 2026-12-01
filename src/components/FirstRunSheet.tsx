"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Carrot, CookingPot, Share2, X } from "lucide-react";
import { db } from "@/lib/db";
import { useProfile, useSession } from "@/lib/auth";

const GUEST_KEY = "pantrypal.onboarded.v1";

const STEPS = [
  {
    Icon: Carrot,
    title: "Add a few pantry staples",
    body: "Rice, garlic, eggs, whatever is actually in the kitchen. coci plans around it.",
    href: "/pantry",
    action: "Open the pantry",
  },
  {
    Icon: CookingPot,
    title: "Generate your first plan",
    body: "Pick the days, servings and budget. You get meals plus the missing shopping list; saving stocks the pantry and files the dishes in My recipes.",
    href: "#planner",
    action: "Go to the planner",
  },
  {
    Icon: Share2,
    title: "Share it with the board",
    body: "Put a plan you like on the community board so other cooks can save it.",
    href: "/community",
    action: "See the community board",
  },
];

/**
 * A one-time, in-page welcome note for a new account. It is intentionally not
 * a blocking modal: the planner stays usable underneath, and dismissing it
 * writes the marker so it never returns.
 */
export default function FirstRunSheet() {
  const session = useSession();
  const { profile, loading } = useProfile();
  const [guestReady, setGuestReady] = useState(false);
  const [guestSeen, setGuestSeen] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    try {
      setGuestSeen(window.localStorage.getItem(GUEST_KEY) === "1");
    } catch {
      // Storage blocked: the note is harmless if it appears again next visit.
    }
    setGuestReady(true);
  }, []);

  const signedIn =
    session !== undefined && session !== null && !session.user.is_anonymous;

  const dismiss = useCallback(async () => {
    setDismissed(true);
    if (signedIn && profile) {
      const sb = db();
      if (sb) {
        const { error } = await sb
          .from("profiles")
          .update({ onboarded_at: new Date().toISOString() })
          .eq("id", profile.id);
        if (!error) window.dispatchEvent(new Event("coci:profile-updated"));
      }
      return;
    }
    try {
      window.localStorage.setItem(GUEST_KEY, "1");
    } catch {
      // The note still closes for this visit.
    }
  }, [signedIn, profile]);

  if (!guestReady || dismissed || session === undefined) return null;
  const show = signedIn
    ? !loading && profile !== null && !profile.onboarded_at
    : !guestSeen;
  if (!show) return null;

  return (
    <section
      aria-labelledby="first-run-title"
      className="index-card mb-8 border-l-4 border-sun p-5 sm:p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-wide text-sun-deep uppercase">
            First time here
          </p>
          <h2 id="first-run-title" className="mt-1 font-display text-2xl font-semibold">
            Welcome to coci
          </h2>
          <p className="mt-1 text-sm text-mute">
            Three small steps and dinner stops being a guessing game.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void dismiss()}
          aria-label="Dismiss welcome"
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-mute transition-colors hover:bg-paper-deep hover:text-ink"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>

      <ol className="mt-4 grid gap-3 sm:grid-cols-3">
        {STEPS.map(({ Icon, title, body, href, action }, index) => (
          <li key={title} className="rounded-sm border border-line bg-card p-4">
            <span className="flex size-9 items-center justify-center rounded-full bg-herb/10 text-herb">
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-bold">
              {index + 1}. {title}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-mute">{body}</p>
            <Link
              href={href}
              onClick={() => void dismiss()}
              className="mt-3 inline-flex min-h-9 items-center text-xs font-bold text-herb underline underline-offset-4 active:opacity-70"
            >
              {action}
            </Link>
          </li>
        ))}
      </ol>

      <button
        type="button"
        onClick={() => void dismiss()}
        className="mt-4 min-h-10 rounded-full bg-herb px-5 text-sm font-bold text-paper transition-opacity hover:opacity-90 active:opacity-70"
      >
        Got it, let me cook
      </button>
    </section>
  );
}
