"use client";

import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";

const REVEAL = 80;

/**
 * A phone row that slides left to reveal a delete target. The reveal is a
 * convenience only; every caller keeps its visible, keyboard-reachable action
 * as the accessible path, so screen readers never depend on the gesture.
 */
export default function SwipeToDelete({
  onDelete,
  children,
  className = "",
}: {
  onDelete: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  const startX = useRef<number | null>(null);
  const startY = useRef<number | null>(null);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);

  const reset = () => {
    startX.current = null;
    startY.current = null;
    setDragging(false);
    setOffset(0);
  };

  return (
    <div className={`relative overflow-hidden ${className}`}>
      <button
        type="button"
        tabIndex={-1}
        aria-hidden="true"
        onClick={() => {
          reset();
          onDelete();
        }}
        className="absolute inset-y-0 right-0 flex w-20 items-center justify-center bg-brake text-on-brake"
      >
        <Trash2 className="size-5" aria-hidden="true" />
      </button>
      <div
        onTouchStart={(e) => {
          const touch = e.touches[0];
          if (!touch) return;
          startX.current = touch.clientX;
          startY.current = touch.clientY;
          setDragging(true);
        }}
        onTouchMove={(e) => {
          const touch = e.touches[0];
          if (!touch || startX.current === null || startY.current === null) return;
          const dx = touch.clientX - startX.current;
          const dy = touch.clientY - startY.current;
          if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) return;
          setOffset(Math.max(-REVEAL, Math.min(0, dx)));
        }}
        onTouchEnd={() => {
          if (offset < -REVEAL * 0.45) setOffset(-REVEAL);
          else setOffset(0);
          setDragging(false);
          startX.current = null;
          startY.current = null;
        }}
        onTouchCancel={reset}
        style={{ transform: `translateX(${offset}px)` }}
        className={`relative bg-paper ${dragging ? "" : "transition-transform duration-200"}`}
      >
        {children}
      </div>
    </div>
  );
}
