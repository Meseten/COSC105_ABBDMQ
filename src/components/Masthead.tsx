"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import ThemeToggle from "./ThemeToggle";
import Rail from "./Rail";
import CociLogo from "./CociLogo";
import NotificationBell from "./NotificationBell";
import Avatar from "./Avatar";
import { Search } from "lucide-react";
import { signOut, useProfile, useSession } from "@/lib/auth";

/**
 * The app bar. On phones it behaves like an installed app: a short bar, bare
 * icon targets, and one right-anchored menu for the account. Desktop keeps the
 * section rail plus the roomier header.
 */
export default function Masthead() {
  const router = useRouter();
  const session = useSession();
  const { profile } = useProfile();
  const signedIn = session !== undefined && session !== null && !session.user.is_anonymous;
  const steward = profile?.role === "admin" || profile?.role === "moderator";

  const closeMenu = (e: React.MouseEvent<HTMLElement>) =>
    e.currentTarget.closest("details")?.removeAttribute("open");

  return (
    <>
      <Rail />
      <header className="app-chrome no-print sticky top-0 z-30 border-b border-line/70 bg-paper/90 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4 sm:h-16 sm:px-8">
          <Link
            href="/"
            className="flex items-center gap-1.5 text-herb transition-opacity active:opacity-70"
            aria-label="coci, back to the planner"
          >
            <CociLogo className="size-7 shrink-0 sm:size-8" />
            <span className="font-display text-[1.55rem] font-semibold lowercase leading-none tracking-tight sm:text-[1.7rem]">
              coci
            </span>
          </Link>

          <div className="flex items-center gap-0.5 sm:gap-2">
            <Link
              href="/search"
              aria-label="Search boards, cooks and recipes"
              className="flex size-11 items-center justify-center rounded-full text-mute transition-colors hover:text-herb active:bg-paper-deep"
            >
              <Search className="size-5" aria-hidden="true" />
            </Link>
            <div className="hidden sm:flex">
              <ThemeToggle />
            </div>
            {signedIn && <NotificationBell />}
            {session === undefined ? (
              <span
                aria-hidden="true"
                className="flex size-11 items-center justify-center rounded-full bg-paper-deep text-sm font-bold text-mute"
              >
                ·
              </span>
            ) : signedIn ? (
              <div className="relative">
                <details className="group relative">
                  <summary
                    className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-full p-1 transition-colors active:bg-paper-deep [&::-webkit-details-marker]:hidden"
                    aria-label="Account menu"
                  >
                    <Avatar
                      name={profile?.display_name}
                      url={profile?.avatar_url}
                      size={32}
                    />
                  </summary>
                  <div
                    className="animate-sheet absolute right-0 z-50 mt-2 w-[min(19rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-line bg-card p-1.5 shadow-xl"
                    role="menu"
                  >
                    <Link
                      href="/profile"
                      onClick={closeMenu}
                      role="menuitem"
                      className="flex min-h-12 items-center rounded-xl px-3 text-sm font-bold transition-colors hover:bg-paper-deep active:bg-paper-deep"
                    >
                      Profile and badges
                    </Link>
                    {steward && (
                      <Link
                        href="/moderation"
                        onClick={closeMenu}
                        role="menuitem"
                        className="flex min-h-12 items-center rounded-xl px-3 text-sm font-bold transition-colors hover:bg-paper-deep active:bg-paper-deep"
                      >
                        Steward&apos;s desk
                      </Link>
                    )}
                    <Link
                      href="/settings"
                      onClick={closeMenu}
                      role="menuitem"
                      className="flex min-h-12 items-center rounded-xl px-3 text-sm font-bold transition-colors hover:bg-paper-deep active:bg-paper-deep"
                    >
                      Account settings
                    </Link>
                    <Link
                      href="/help"
                      onClick={closeMenu}
                      role="menuitem"
                      className="flex min-h-12 items-center rounded-xl px-3 text-sm font-bold transition-colors hover:bg-paper-deep active:bg-paper-deep"
                    >
                      Help and feedback
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={async () => {
                        await signOut();
                        router.refresh();
                      }}
                      className="flex min-h-12 w-full items-center rounded-xl px-3 text-left text-sm font-bold text-brake transition-colors hover:bg-paper-deep active:bg-paper-deep"
                    >
                      Sign out
                    </button>
                  </div>
                </details>
              </div>
            ) : (
              <Link
                href="/login"
                className="min-h-10 rounded-full bg-herb px-4 py-2 text-sm font-bold text-paper transition-opacity hover:opacity-90 active:opacity-80"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
