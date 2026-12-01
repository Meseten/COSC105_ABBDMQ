"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSaveData } from "@/lib/use-save-data";
import { t, useLang, type CopyKey } from "@/lib/i18n";
import {
  ChefHat,
  ClipboardList,
  MessagesSquare,
  NotebookPen,
  PackageOpen,
  Search,
  ShoppingCart,
  CircleHelp,
  Settings,
  Users,
} from "lucide-react";

/**
 * Desktop sections. Everything here is a destination the phone reaches through
 * the tab bar or the profile rows; notifications live in the app bar on both
 * sizes, so they are not repeated here.
 */
const GROUPS: {
  headingKey: CopyKey;
  items: { href: string; labelKey: CopyKey; Icon: typeof ChefHat }[];
}[] = [
  {
    headingKey: "cook",
    items: [
      { href: "/", labelKey: "plan", Icon: NotebookPen },
      { href: "/saved", labelKey: "kitchen", Icon: ChefHat },
      { href: "/groceries", labelKey: "groceries", Icon: ShoppingCart },
      { href: "/pantry", labelKey: "pantry", Icon: PackageOpen },
    ],
  },
  {
    headingKey: "recipesGroup",
    items: [{ href: "/recipes", labelKey: "myRecipes", Icon: ClipboardList }],
  },
  {
    headingKey: "together",
    items: [
      { href: "/community", labelKey: "community", Icon: Users },
      { href: "/search", labelKey: "search", Icon: Search },
      { href: "/assistant", labelKey: "chefPan", Icon: MessagesSquare },
    ],
  },
  {
    headingKey: "you",
    items: [
      { href: "/help", labelKey: "help", Icon: CircleHelp },
      { href: "/settings", labelKey: "settings", Icon: Settings },
    ],
  },
];

export default function Rail() {
  const pathname = usePathname();
  const lang = useLang();
  const saveData = useSaveData();

  return (
    <nav
      aria-label="Sections"
      className="fixed top-16 bottom-0 left-0 z-30 hidden w-60 flex-col overflow-y-auto border-r border-line bg-paper px-3 py-5 lg:flex"
    >
      {GROUPS.map((group) => (
        <div key={group.headingKey} className="mb-4">
          <p className="px-3 pb-1 text-[11px] font-bold tracking-widest text-mute uppercase">
            {t(group.headingKey, lang)}
          </p>
          <ul className="flex flex-col gap-0.5">
            {group.items.map(({ href, labelKey, Icon }) => {
              const active =
                href === "/" ? pathname === "/" : pathname.startsWith(href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    prefetch={!saveData}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-10 items-center gap-3 rounded-md px-3 text-sm font-bold transition-colors ${
                      active
                        ? "bg-herb/15 text-herb"
                        : "text-ink-soft hover:bg-paper-deep hover:text-ink"
                    }`}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                    {t(labelKey, lang)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <div className="mt-auto px-3 text-xs text-mute">Cooked with what you have.</div>
    </nav>
  );
}
