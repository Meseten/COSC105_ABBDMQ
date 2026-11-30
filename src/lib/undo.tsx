"use client";

import toast from "react-hot-toast";

/**
 * Five-second undo for destructive actions. The caller removes the row
 * optimistically and only performs the real delete when the timer expires.
 */
export function showUndo(
  message: string,
  onUndo: () => void,
  onExpire: () => void | Promise<void>,
): () => void {
  let settled = false;
  const id = toast(
    (t) => (
      <span className="flex items-center gap-3 text-sm">
        <span>{message}</span>
        <button
          type="button"
          onClick={() => {
            if (settled) return;
            settled = true;
            onUndo();
            toast.dismiss(t.id);
          }}
          className="font-bold text-herb underline underline-offset-4"
        >
          Undo
        </button>
      </span>
    ),
    { duration: 5000 },
  );
  const timer = window.setTimeout(() => {
    if (settled) return;
    settled = true;
    void onExpire();
  }, 5000);
  return () => {
    if (settled) return;
    settled = true;
    window.clearTimeout(timer);
    toast.dismiss(id);
  };
}
