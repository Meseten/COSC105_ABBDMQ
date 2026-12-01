"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { CookingPot, Notebook, Users, Search, CircleUser } from "lucide-react";
import { getSignedInUserId } from "@/lib/plans";
import { subscribeToNotifications, unreadCount } from "@/lib/notifications";
import { useSaveData } from "@/lib/use-save-data";
import { t, useLang, type CopyKey } from "@/lib/i18n";

/**
 * The phone bar: five thumb-reach tabs, icon over label, the one you are on
 * marked with aria-current, a full-width top edge and a heavier icon. Same
 * destinations and labels as the desktop rail, so the two never disagree.
 */
const TABS: { href: string; labelKey: CopyKey; icon: typeof Users }[] = [
  { href: "/community", labelKey: "community", icon: Users },
  { href: "/search", labelKey: "search", icon: Search },
  { href: "/", labelKey: "plan", icon: CookingPot },
  { href: "/saved", labelKey: "kitchen", icon: Notebook },
  { href: "/profile", labelKey: "profile", icon: CircleUser },
];

export default function MobileTabBar() {
  const pathname = usePathname();
  const lang = useLang();
  const saveData = useSaveData();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    let alive = true;
    let stop = () => {};
    void getSignedInUserId().then(async (uid) => {
      if (!uid || !alive) return;
      const refresh = async () => {
        const next = await unreadCount(uid);
        if (alive) setUnread(next);
      };
      await refresh();
      if (alive) stop = subscribeToNotifications(uid, () => void refresh());
    });
    return () => {
      alive = false;
      stop();
    };
  }, []);

  useEffect(() => {
    const nav = navigator as Navigator & {
      setAppBadge?: (count: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (unread > 0) void nav.setAppBadge?.(unread).catch(() => {});
    else void nav.clearAppBadge?.().catch(() => {});
  }, [unread]);

  if (pathname === "/login") return null;

  return (
    <nav
      aria-label="Main"
      className="app-chrome no-print fixed inset-x-0 bottom-0 z-40 border-t border-line/70 bg-card/90 backdrop-blur-xl lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {TABS.map((tab) => {
          const active =
            tab.href === "/" ? pathname === "/" : pathname.startsWith(tab.href);
          const Icon = tab.icon;
          return (
            <li key={tab.href} className="flex">
              <Link
                href={tab.href}
                prefetch={!saveData}
                aria-current={active ? "page" : undefined}
                aria-label={
                  tab.href === "/profile" && unread > 0
                    ? `Profile, ${unread} unread notifications`
                    : undefined
                }
                className={`relative flex min-h-[3.4rem] flex-1 flex-col items-center justify-center gap-0.5 border-t-2 px-1 pt-1.5 pb-1.5 text-[10px] font-bold tracking-tight transition-transform active:scale-[0.93] ${
                  active ? "border-herb text-herb" : "border-transparent text-mute"
                }`}
              >
                <Icon
                  className="size-[26px]"
                  strokeWidth={active ? 2.5 : 1.9}
                  aria-hidden="true"
                />
                <span>{t(tab.labelKey, lang)}</span>
                {tab.href === "/profile" && unread > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1 right-[calc(50%-1.35rem)] size-2 rounded-full bg-brake ring-2 ring-card"
                  />
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
