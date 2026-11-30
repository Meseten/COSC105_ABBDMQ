"use client";

/**
 * Translation scaffold. The copy pass is deliberately incremental: the keys
 * below cover the app shell and the most-used actions, while the kitchen
 * journal voice stays in English until a native-speaker review. No string is
 * machine-translated at runtime.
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
    settings: "Settings",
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
    window.dispatchEvent(new Event("coci:lang"));
  } catch {
    // the switch still applies for this visit through a caller's state
  }
}

export function t(key: CopyKey, lang: Lang = getLang()): string {
  return COPY[lang][key];
}
