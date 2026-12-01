"use client";

import { useEffect, useState } from "react";

/**
 * Shell copy. The kitchen journal stays in English until a native-speaker
 * review; navigation, account and offline labels switch together so the app
 * does not become a half-translated screen. No string is machine-translated at
 * runtime.
 */

export type Lang = "en" | "tl";

const KEY = "coci.lang";

const COPY = {
  en: {
    community: "Community",
    search: "Search",
    plan: "Plan",
    kitchen: "Kitchen",
    groceries: "Groceries",
    pantry: "Pantry",
    profile: "Profile",
    settings: "Settings",
    myRecipes: "My recipes",
    help: "Help & feedback",
    chefPan: "Chef Pan",
    cook: "Cook",
    recipesGroup: "Recipes",
    together: "Together",
    you: "You",
    language: "Language",
    english: "English",
    tagalog: "Tagalog",
    notifications: "Notifications",
    accountMenu: "Account menu",
    profileBadges: "Profile and badges",
    stewardDesk: "Steward's desk",
    signIn: "Sign in",
    signOut: "Sign out",
    save: "Save",
    cancel: "Cancel",
    loading: "Loading...",
    offline: "You are offline. Saved plans still open.",
  },
  tl: {
    community: "Komunidad",
    search: "Hanapin",
    plan: "Plano",
    kitchen: "Kusina",
    groceries: "Pamilihan",
    pantry: "Paminggalan",
    profile: "Profile",
    settings: "Mga setting",
    myRecipes: "Aking mga resipe",
    help: "Tulong at puna",
    chefPan: "Chef Pan",
    cook: "Luto",
    recipesGroup: "Mga resipe",
    together: "Sama-sama",
    you: "Ikaw",
    language: "Wika",
    english: "Ingles",
    tagalog: "Tagalog",
    notifications: "Mga abiso",
    accountMenu: "Menu ng account",
    profileBadges: "Profile at mga badge",
    stewardDesk: "Desk ng steward",
    signIn: "Mag-sign in",
    signOut: "Mag-sign out",
    save: "I-save",
    cancel: "Kanselahin",
    loading: "Naglo-load...",
    offline: "Wala kang signal. Bubukas pa rin ang mga naka-save na plano.",
  },
} as const;

export type CopyKey = keyof (typeof COPY)["en"];

export function getLang(): Lang {
  if (typeof window === "undefined") return "en";
  try {
    return localStorage.getItem(KEY) === "tl" ? "tl" : "en";
  } catch {
    return "en";
  }
}

export function setLang(lang: Lang): void {
  try {
    localStorage.setItem(KEY, lang);
    document.documentElement.lang = lang === "tl" ? "tl" : "en";
    window.dispatchEvent(new Event("coci:lang"));
  } catch {
    // the switch still applies for this visit through a caller's state
  }
}

export function t(key: CopyKey, lang: Lang = getLang()): string {
  return COPY[lang][key];
}

/** Reads the device choice and follows switches made in Settings. */
export function useLang(): Lang {
  const [lang, setLangState] = useState<Lang>("en");
  useEffect(() => {
    const sync = () => setLangState(getLang());
    sync();
    window.addEventListener("coci:lang", sync);
    return () => window.removeEventListener("coci:lang", sync);
  }, []);
  return lang;
}
