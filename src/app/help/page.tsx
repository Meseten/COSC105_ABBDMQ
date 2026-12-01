"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { BookOpen, CircleHelp, MessageCircleHeart, Send } from "lucide-react";
import Masthead from "@/components/Masthead";
import BackButton from "@/components/BackButton";
import Footer from "@/components/Footer";
import { db } from "@/lib/db";
import { useSession } from "@/lib/auth";

const FAQ: { q: string; a: string }[] = [
  {
    q: "What does coci actually do?",
    a: "You list the ingredients you already have, set servings, days, diet and a peso budget, and it drafts a day-by-day meal plan plus a shopping list of only the missing items. Plans save to your kitchen board and, when signed in, to your account.",
  },
  {
    q: "What does saving a plan cost me in effort?",
    a: "One tap, and three shelves update: the plan lands on your kitchen board, the ingredients you gave the planner are added to your pantry, and every dish in the plan is filed in My recipes. The missing items become the grocery list for that plan.",
  },
  {
    q: "I typed ingredients in the planner. Why did the pantry look empty?",
    a: "Before, the planner and the pantry were separate lists. Now the planner starts from your pantry shelf, and saving a plan stocks the pantry with the ingredients you used. If you have older plans, save one once and its pantry list appears.",
  },
  {
    q: "Why does a plan show an estimated ₱0?",
    a: "Because its shopping list is empty: the pantry covered every dish in that plan. The plan now says that directly and shows the estimated value of the pantry stock it uses. When there are items to buy, every line carries a peso estimate.",
  },
  {
    q: "Can I cross out or edit grocery items?",
    a: "Yes. Tick a line to cross it off (the tick syncs to your account), use the pencil to change its name, amount or price, add your own lines, and press Move picked to pantry after paying so the next plan knows what you own.",
  },
  {
    q: "What are grocery trips for?",
    a: "They record what the market actually charged, next to the estimate your saved plans produced. Record a trip after a run and over a few weeks you can see whether your planning is realistic or prices moved. It is a reality check, not a second budget.",
  },
  {
    q: "Where is my data kept?",
    a: "Without an account: on this device only. With an account: your profiles, plans, shared posts, likes and recipes are stored in a Supabase database, protected by row-level security so only you can read your own rows. Chef Pan's chats live in your browser for the session, not on our servers.",
  },
  {
    q: "How do XP, levels and streaks work?",
    a: "Saving your first plan of the day grants XP once per server, not per refresh. XP builds levels, a daily save builds your streak, and milestones award badges. The top-cooks list ranks everyone by XP.",
  },
  {
    q: "Who can delete community posts?",
    a: "You can delete your own posts any time. Moderators and the admin role can remove any post or chat message that breaks the house rules. The rules and role system are enforced in the database, so the button simply does not appear for regular cooks.",
  },
  {
    q: "How do I delete everything?",
    a: "Account settings has a download for a full copy of your data (JSON) and a danger zone that erases your account plus every related row (plans, posts, likes, chats, recipes) immediately.",
  },
  {
    q: "Why did Chef Pan stop answering?",
    a: "Chef Pan answers through Google's Gemini service. If the free tier is busy it retries other lanes automatically. If it still fails, wait a few seconds and ask again. Your rate limit is one question every few seconds so the shared key stays fair.",
  },
];

const TOPICS = [
  { code: "general", label: "General" },
  { code: "bug", label: "Something broke" },
  { code: "idea", label: "A feature idea" },
  { code: "content", label: "Bad community post" },
  { code: "account", label: "My account or data" },
];

export default function HelpPage() {
  const session = useSession();
  const signedIn = session !== undefined && session !== null && !session.user.is_anonymous;
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [topic, setTopic] = useState("general");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? FAQ.filter((f) => (f.q + f.a).toLowerCase().includes(q)) : FAQ;
  }, [query]);

  const send = async () => {
    if (!signedIn) {
      toast.error("Sign in to send feedback.");
      return;
    }
    if (message.trim().length < 5) {
      toast.error("Tell us a bit more than a wave.");
      return;
    }
    setBusy(true);
    try {
      const sb = db();
      if (!sb) throw new Error("Storage not configured.");
      const { error } = await sb.from("feedback").insert({
        topic,
        message: message.trim().slice(0, 2000),
        page: window.location.pathname,
      });
      if (error) throw error;
      setMessage("");
      toast.success("Feedback received. Thank you!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send feedback.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Masthead />
      <main id="pp-main" className="mx-auto max-w-3xl px-5 sm:px-8">
        <section className="py-8">
          <BackButton fallbackHref="/" label="Back home" />
          <h1 className="flex items-center gap-2 font-display text-3xl font-semibold">
            <CircleHelp className="size-7 text-herb" aria-hidden="true" />
            Help & feedback
          </h1>
          <p className="mt-1 text-sm text-mute">
            Quick answers first. If that misses, the feedback form below reaches the
            developer directly.
          </p>
          <Link
            href="/guide"
            className="mt-4 flex items-center gap-3 rounded-sm border-l-4 border-herb bg-paper-deep px-4 py-3 transition-colors active:opacity-70 hover:bg-line"
          >
            <BookOpen className="size-5 shrink-0 text-herb" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold">New here? Read the walkthrough</span>
              <span className="mt-0.5 block text-xs text-mute">
                Pantry to plan to groceries to recipes, plus what the peso estimates and
                grocery trips mean.
              </span>
            </span>
          </Link>
        </section>

        <label className="flex flex-col gap-1 text-sm font-bold">
          <span className="sr-only">Search the help answers</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search: streaks, moderation, delete account..."
            className="h-11 px-3 text-base font-normal"
          />
        </label>

        <ul className="mt-4 flex flex-col gap-2">
          {shown.map((f) => {
            const isOpen = open === f.q;
            return (
              <li key={f.q} className="index-card overflow-hidden">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : f.q)}
                  className="flex min-h-12 w-full items-center justify-between gap-4 px-4 py-3 text-left text-sm font-bold transition-colors hover:bg-paper-deep"
                >
                  {f.q}
                  <span aria-hidden="true" className={`text-herb transition-transform ${isOpen ? "rotate-45" : ""}`}>
                    +
                  </span>
                </button>
                {isOpen && <p className="px-4 pb-4 text-sm text-mute">{f.a}</p>}
              </li>
            );
          })}
          {shown.length === 0 && (
            <li className="py-6 text-sm text-mute">
              Nothing matches “{query}”. Try a shorter word, or send feedback below.
            </li>
          )}
        </ul>

        <section className="my-10 border-t border-line pt-5">
          <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
            <MessageCircleHeart className="size-5 text-herb" aria-hidden="true" />
            Send feedback
          </h2>
          {session === undefined ? (
            <p className="mt-1 text-sm text-mute">
              <span className="simmer">Deciding who you are...</span>
            </p>
          ) : !signedIn ? (
            <div className="mt-1">
              <p className="text-sm text-mute">
                Feedback needs an account now, so the inbox stays readable and spam-free.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Link
                  href="/login"
                  className="inline-flex min-h-11 items-center rounded-full bg-herb px-5 text-sm font-bold text-paper active:opacity-70"
                >
                  Sign in to send feedback
                </Link>
                <span className="text-xs text-mute">
                  Or email{" "}
                  <a
                    href="mailto:benjamesduag.edu@gmail.com"
                    className="font-bold text-herb underline underline-offset-4"
                  >
                    benjamesduag.edu@gmail.com
                  </a>
                </span>
              </div>
            </div>
          ) : (
            <>
          <p className="mt-1 text-xs text-mute">
            Signed in: feedback lands in the admin inbox tied to your account.
          </p>
          <label className="mt-3 flex flex-col gap-1 text-sm font-bold">
            Topic
            <select
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="h-11 px-3 text-base font-normal"
            >
              {TOPICS.map((t) => (
                <option key={t.code} value={t.code}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-3 flex flex-col gap-1 text-sm font-bold">
            Message
            <textarea
              value={message}
              rows={4}
              maxLength={2000}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="What helped? What broke? What should we cook up next?"
              className="px-3 py-2 text-base font-normal"
            />
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void send()}
              disabled={busy}
              className="inline-flex min-h-11 items-center gap-2 rounded-sm bg-herb px-5 text-sm font-bold text-paper transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              <Send className="size-4" aria-hidden="true" />
              {busy ? "Sending..." : "Send it"}
            </button>
            <span className="text-xs text-mute">
              Urgent problems (account or data):{" "}
              <a
                href="mailto:benjamesduag.edu@gmail.com"
                className="font-bold text-herb underline underline-offset-4"
              >
                benjamesduag.edu@gmail.com
              </a>
            </span>
          </div>
            </>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
