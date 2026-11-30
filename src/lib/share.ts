"use client";

/**
 * Native share sheet when the browser has one, clipboard otherwise. Returns
 * what happened so each screen can write its own toast.
 */
export async function shareLink(input: {
  title: string;
  text?: string;
  url: string;
}): Promise<"shared" | "copied" | "cancelled" | "blocked"> {
  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({
        title: input.title,
        text: input.text,
        url: input.url,
      });
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return "cancelled";
      // Share can fail on desktop; the clipboard below is the fallback.
    }
  }
  try {
    await navigator.clipboard.writeText(input.url);
    return "copied";
  } catch {
    return "blocked";
  }
}
