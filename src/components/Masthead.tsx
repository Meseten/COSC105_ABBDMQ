"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ThemeToggle from "./ThemeToggle";
import Rail from "./Rail";
import CociLogo from "./CociLogo";
import NotificationBell from "./NotificationBell";
import Avatar from "./Avatar";
import { signOut, useProfile, useSession } from "@/lib/auth";
import { t, useLang } from "@/lib/i18n";

/**
 * The app bar holds only what is not navigation: the brand, theme,
 * notifications and the account. Sections live in the rail on desktop and in
 * the tab bar on phones, so the bar never repeats a destination.
 */
export default function Masthead() {
  const router = useRouter();
  const lang = useLang();
  const session = useSession();
  const { profile } = useProfile();
  const signedIn = session !== undefined && session !== null && !session.user.is_anonymous;
  const steward = profile?.role === "admin" || profile?.role === "moderator";
  const [tucked, setTucked] = useState(false);

  // Phones scroll the masthead away and bring it back on the first upward
  // gesture; desktop keeps the rail and bar fixed.
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      if (window.innerWidth >= 1024) {
        setTucked(false);
        return;
      }
      const y = window.scrollY;
      if (y < 24) setTucked(false);
      else if (y > last + 8) setTucked(true);
      else if (y < last - 8) setTucked(false);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const closeMenu = (e: React.MouseEvent<HTMLElement>) =>
    e.currentTarget.closest("details")?.removeAttribute("open");

  return (
    <>
      <Rail />
      <header
        className={`app-chrome no-print sticky top-0 z-30 border-b border-line/70 bg-paper/90 pt-[env(safe-area-inset-top)] backdrop-blur-xl transition-transform duration-200 ${
          tucked ? "-translate-y-full" : ""
        }`}
      >
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-5 sm:h-16 sm:px-8">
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

          <div className="flex items-center gap-0.5 sm:gap-1.5">
            <ThemeToggle />
            {signedIn && <NotificationBell />}
            {session === undefined ? (
              <span aria-hidden="true" className="size-11 rounded-full bg-paper-deep" />
            ) : signedIn ? (
              <details className="relative">
                <summary
                  className="flex min-h-11 cursor-pointer list-none items-center rounded-full p-1 transition-colors active:bg-paper-deep [&::-webkit-details-marker]:hidden"
                  aria-label={t("accountMenu", lang)}
                >
                  <Avatar name={profile?.display_name} url={profile?.avatar_url} size={32} />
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
                    {t("profileBadges", lang)}
                  </Link>
                  {steward && (
                    <Link
                      href="/moderation"
                      onClick={closeMenu}
                      role="menuitem"
                      className="flex min-h-12 items-center rounded-xl px-3 text-sm font-bold transition-colors hover:bg-paper-deep active:bg-paper-deep"
                    >
                      {t("stewardDesk", lang)}
                    </Link>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={async () => {
                      await signOut();
                      router.refresh();
                    }}
                    className="flex min-h-12 w-full items-center rounded-xl px-3 text-left text-sm font-bold text-brake transition-colors hover:bg-paper-deep active:bg-paper-deep"
                  >
                    {t("signOut", lang)}
                  </button>
                </div>
              </details>
            ) : (
              <Link
                href="/login"
                className="min-h-10 rounded-full bg-herb px-4 py-2 text-sm font-bold text-paper transition-opacity hover:opacity-90 active:opacity-80"
              >
                {t("signIn", lang)}
              </Link>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
