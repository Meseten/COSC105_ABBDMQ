"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CookingPot, Notebook, Users, Search, CircleUser } from "lucide-react";

/**
 * The phone bar: five thumb-reach tabs, icon over label, the one you are on
 * marked with aria-current, a top indicator and a heavier icon. Desktop keeps
 * the left rail, so the bar only lives under lg.
 */
const TABS = [
  { href: "/community", label: "Community", icon: Users },
  { href: "/search", label: "Search", icon: Search },
  { href: "/", label: "Plan", icon: CookingPot },
  { href: "/saved", label: "Kitchen", icon: Notebook },
  { href: "/profile", label: "Profile", icon: CircleUser },
] as const;

export default function MobileTabBar() {
  const pathname = usePathname();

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
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-[3.4rem] flex-1 flex-col items-center justify-center gap-0.5 px-1 pb-1.5 pt-2 text-[10px] font-bold tracking-tight transition-transform active:scale-[0.93] ${
                  active ? "text-herb" : "text-mute"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-6 top-0 h-0.5 rounded-full bg-herb transition-opacity ${
                    active ? "opacity-100" : "opacity-0"
                  }`}
                />
                <Icon
                  className="size-[26px]"
                  strokeWidth={active ? 2.5 : 1.9}
                  aria-hidden="true"
                />
                <span>{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
