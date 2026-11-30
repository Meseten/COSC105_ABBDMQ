"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

type Choice = "system" | "light" | "dark";

const NEXT: Record<Choice, Choice> = {
  light: "dark",
  dark: "system",
  system: "light",
};

const LABEL: Record<Choice, string> = {
  light: "Switch to dark mode",
  dark: "Switch to system theme",
  system: "Switch to light mode",
};

export default function ThemeToggle() {
  const [choice, setChoice] = useState<Choice | null>(null);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("pantrypal.theme");
      setChoice(stored === "light" || stored === "dark" ? stored : "system");
    } catch {
      setChoice("system");
    }
  }, []);

  if (choice === null) {
    // Same footprint as the button, no box, so the bar never shifts.
    return (
      <span aria-hidden="true" className="flex size-10 items-center justify-center">
        <Sun className="size-4 text-mute opacity-40" />
      </span>
    );
  }

  const cycle = () => {
    const next = NEXT[choice];
    try {
      if (next === "system") localStorage.removeItem("pantrypal.theme");
      else localStorage.setItem("pantrypal.theme", next);
    } catch {
      // Private mode may block storage; the attribute still applies this visit.
    }
    if (next === "system") {
      document.documentElement.removeAttribute("data-theme");
    } else {
      document.documentElement.setAttribute("data-theme", next);
    }
    setChoice(next);
  };

  return (
    <button
      type="button"
      onClick={cycle}
      aria-pressed={choice !== "system"}
      aria-label={LABEL[choice]}
      title={LABEL[choice]}
      className="flex size-10 items-center justify-center rounded-full text-mute transition-colors hover:text-sun-deep active:bg-paper-deep"
    >
      {choice === "system" ? (
        <Monitor className="size-5" aria-hidden="true" />
      ) : choice === "dark" ? (
        <Sun className="size-5" aria-hidden="true" />
      ) : (
        <Moon className="size-5" aria-hidden="true" />
      )}
    </button>
  );
}
