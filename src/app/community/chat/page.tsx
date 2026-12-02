"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import Masthead from "@/components/Masthead";
import BackButton from "@/components/BackButton";
import Footer from "@/components/Footer";
import { db } from "@/lib/db";
import { getSignedInUserId } from "@/lib/plans";
import { loadChatHistory, sendChatMessage, type ChatMessageRow } from "@/lib/community";
import { loadBlockedIds } from "@/lib/blocks";
import { useProfile, useSession } from "@/lib/auth";
import { haptic } from "@/lib/haptics";
import { useVisualViewport } from "@/lib/use-visual-viewport";
import ReportButton from "@/components/ReportButton";
import { ChatBubblesSkeleton } from "@/components/PageSkeletons";

function when(iso: string): string {
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min ago`;
  return new Intl.DateTimeFormat("en-PH", {
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
}

export default function ChatRoomPage() {
  const session = useSession();
  const { profile } = useProfile();
  const signedIn = session !== undefined && session !== null && !session.user.is_anonymous;
  const canModerate = profile?.role === "admin" || profile?.role === "moderator";
  const [messages, setMessages] = useState<ChatMessageRow[] | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [chatCursor, setChatCursor] = useState<string | null>(null);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [sending, setSending] = useState(false);
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const topRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastCount = useRef(0);
  const blockedRef = useRef<Set<string>>(new Set());
  const [nearBottom, setNearBottom] = useState(true);
  const [newPill, setNewPill] = useState(false);
  const { height: viewportHeight } = useVisualViewport();

  useEffect(() => {
    if (session === undefined) return;
    let alive = true;
    void getSignedInUserId().then(async (uid) => {
      if (!alive) return;
      setUserId(uid);
      const hidden = await loadBlockedIds(uid);
      if (!alive) return;
      blockedRef.current = hidden;
      setBlocked(hidden);
      const page = await loadChatHistory();
      if (!alive) return;
      setMessages(page.rows.filter((m) => !hidden.has(m.user_id)));
      setChatCursor(page.nextCursor);
    });

    const sb = db();
    const channel = sb?.channel("pantrypal-chat-room").on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "chat_messages",
      },
      (payload) => {
        const row = payload.new as {
          id: number;
          user_id: string;
          content: string;
          created_at: string;
        } | null;
        if (!row || blockedRef.current.has(row.user_id)) return;
        setMessages((prev) => {
          const list = prev ?? [];
          if (list.some((m) => String(m.id) === String(row.id))) return list;
          return [...list, row].slice(-200);
        });
      },
    );

    channel?.subscribe();
    return () => {
      alive = false;
      void channel?.unsubscribe();
    };
  }, [session]);

  useEffect(() => {
    if (blocked.size === 0) return;
    setMessages((prev) => prev?.filter((m) => !blocked.has(m.user_id)) ?? null);
  }, [blocked]);

  const [nameMap, setNameMap] = useState<Record<string, string>>({});

  useEffect(() => {
    const list = messages ?? [];
    const missing = list
      .map((m) => m.user_id)
      .filter((id) => !(id in nameMap));
    if (missing.length === 0) return;
    let alive = true;
    const sb = db();
    if (!sb) return;
    void sb
      .from("profiles")
      .select("id, display_name")
      .in("id", [...new Set(missing)])
      .then(({ data }) => {
        if (!alive || !data) return;
        const next = { ...nameMap };
        for (const row of data as { id: string; display_name: string }[]) {
          next[row.id] = row.display_name;
        }
        setNameMap(next);
      });
    return () => {
      alive = false;
    };
  }, [messages, nameMap]);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!signedIn) {
      toast.error("Sign in to join the kitchen talk.");
      return;
    }
    if (!draft.trim() || sending) return;
    // The first paint can beat the session lookup; resolve the id here so an
    // early send is posted instead of quietly dropped.
    const who = userId ?? (await getSignedInUserId());
    if (!who) return;
    if (!userId) setUserId(who);
    const content = draft.trim().slice(0, 300);
    setDraft("");
    setSending(true);
    try {
      const posted = await sendChatMessage(content, who);
      if (posted) {
        setNearBottom(true);
        setNewPill(false);
        // The realtime INSERT can arrive before this response, so add only when
        // the row is not already on screen.
        setMessages((prev) => {
          const list = prev ?? [];
          if (list.some((m) => String(m.id) === String(posted.id))) return list;
          return [...list, posted].slice(-80);
        });
      } else {
        toast.error("Message did not send. Try again.");
        setDraft(content);
      }
    } finally {
      setSending(false);
    }
  };

  const scrollToEnd = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    topRef.current?.scrollIntoView({
      behavior: reduce ? "auto" : "smooth",
      block: "end",
    });
  };

  const loadEarlier = async () => {
    if (!chatCursor || loadingEarlier) return;
    const el = scrollRef.current;
    const previousHeight = el?.scrollHeight ?? 0;
    const previousTop = el?.scrollTop ?? 0;
    setLoadingEarlier(true);
    try {
      const page = await loadChatHistory(chatCursor);
      const visible = page.rows.filter((m) => !blockedRef.current.has(m.user_id));
      if (visible.length === 0) {
        setChatCursor(page.nextCursor);
        return;
      }
      // Prepending history must not look like a new message, and the reader's
      // place in the room must stay under the same thumb.
      lastCount.current += visible.length;
      setMessages((prev) => [...visible, ...(prev ?? [])]);
      setChatCursor(page.nextCursor);
      requestAnimationFrame(() => {
        if (!el) return;
        el.scrollTop = previousTop + (el.scrollHeight - previousHeight);
      });
    } finally {
      setLoadingEarlier(false);
    }
  };

  useEffect(() => {
    const count = messages?.length ?? 0;
    if (count > lastCount.current) {
      if (nearBottom) scrollToEnd();
      else setNewPill(true);
    }
    lastCount.current = count;
  }, [messages, nearBottom]);

  const remove = async (msg: ChatMessageRow) => {
    const sb = db();
    const mine = msg.user_id === userId;
    if (!sb || (!mine && !canModerate)) return;
    if (!mine && !window.confirm("Remove this message from the room?")) return;
    haptic();
    const previous = messages;
    setMessages((prev) => prev?.filter((m) => m.id !== msg.id) ?? null);
    const { error } = await sb.from("chat_messages").delete().eq("id", msg.id);
    if (error) {
      setMessages(previous);
      toast.error("Could not remove that message.");
    }
  };

  return (
    <>
      <Masthead />
      <main
        id="pp-main"
        className="mx-auto flex h-[calc(100dvh-11rem)] min-h-[22rem] w-full max-w-2xl flex-col px-5 sm:px-8"
        style={
          viewportHeight
            ? { height: `calc(${viewportHeight}px - 11rem)` }
            : undefined
        }
      >
        <div className="pt-4">
          <BackButton fallbackHref="/community" label="Back to the community board" />
        </div>
        <section className="py-3">
          <h1 className="font-display text-2xl leading-tight font-semibold">Kitchen talk</h1>
          <p className="mt-0.5 text-sm text-mute">
            A live room for the neighborhood: swap warnings, market finds and last-minute
            swaps. {signedIn ? "You are in as yourself." : "Sign in to post."}
          </p>
        </section>

        <div className="relative flex min-h-0 flex-1 flex-col border-t border-line">
          <div
            ref={scrollRef}
            onScroll={() => {
              const el = scrollRef.current;
              if (!el) return;
              const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
              setNearBottom(near);
              if (near) setNewPill(false);
            }}
            className="min-h-0 flex-1 space-y-3 overflow-y-auto py-4"
          >
            {chatCursor && messages !== null && (
              <div className="flex justify-center pb-1">
                <button
                  type="button"
                  onClick={() => void loadEarlier()}
                  disabled={loadingEarlier}
                  className="min-h-9 rounded-full border border-line px-4 text-xs font-bold text-mute transition-colors active:bg-paper-deep hover:border-herb hover:text-herb disabled:opacity-60"
                >
                  {loadingEarlier ? "Fetching earlier messages..." : "Load earlier messages"}
                </button>
              </div>
            )}
            {messages === null ? (
              <ChatBubblesSkeleton rows={5} />
            ) : messages.length === 0 ? (
              <p className="text-sm text-mute">
                Quiet room. Say what you are cooking tonight.
              </p>
            ) : (
              messages.map((m) => {
                const mine = m.user_id === userId;
                return (
                  <div
                    key={m.id}
                    className={`animate-pop flex flex-col ${mine ? "items-end" : "items-start"}`}
                  >
                    <div className="flex items-baseline gap-2 px-1">
                      <span className="text-[11px] font-bold">
                        {mine ? "You" : nameMap[m.user_id] ?? "a cook"}
                      </span>
                      <span className="text-[10px] text-mute">{when(m.created_at)}</span>
                      {(mine || canModerate) ? (
                        <button
                          type="button"
                          onClick={() => void remove(m)}
                          className="text-[10px] text-brake active:opacity-70"
                          aria-label={mine ? "Delete message" : "Remove message as moderator"}
                        >
                          {mine ? "delete" : "remove"}
                        </button>
                      ) : (
                        userId && (
                          <ReportButton
                            kind="chat"
                            id={String(m.id)}
                            reporterId={userId}
                          />
                        )
                      )}
                    </div>
                    <p
                      className={`mt-1 max-w-[85%] rounded-2xl px-3.5 py-2 text-sm break-words ${
                        mine ? "bg-herb text-paper" : "bg-paper-deep"
                      }`}
                    >
                      {m.content}
                    </p>
                  </div>
                );
              })
            )}
            <div ref={topRef} />
          </div>

          {newPill && (
            <button
              type="button"
              onClick={() => {
                setNearBottom(true);
                setNewPill(false);
                scrollToEnd();
              }}
              className="absolute bottom-[4.5rem] left-1/2 z-10 -translate-x-1/2 rounded-full bg-herb px-4 py-2 text-xs font-bold text-paper shadow-lg active:opacity-80"
            >
              New messages
            </button>
          )}

          <form onSubmit={send} className="flex gap-2 border-t border-line py-3">
            <label htmlFor="chat-input" className="sr-only">
              Message
            </label>
            <input
              id="chat-input"
              type="text"
              value={draft}
              maxLength={300}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={signedIn ? "Say hi, or what's for dinner..." : "Sign in to post"}
              enterKeyHint="send"
              autoComplete="off"
              className="h-11 min-w-0 flex-1 rounded-full border-0 bg-paper-deep px-4 text-base"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="min-h-11 rounded-full bg-herb px-5 text-sm font-bold text-paper transition-opacity hover:opacity-90 active:opacity-70 disabled:opacity-60"
            >
              {sending ? "Sending..." : "Send"}
            </button>
          </form>
        </div>
        <p className="py-3 text-center text-[11px] text-mute">
          Be decent in here; the community keeps the room clean. Read the{" "}
          <Link href="/terms" className="underline underline-offset-2">
            house rules
          </Link>
          .
        </p>
      </main>
      <Footer />
    </>
  );
}
