"use client";

import { useEffect, useState } from "react";

type ViewportState = { height: number; keyboardInset: number };

/**
 * visualViewport shrinks when the software keyboard opens even in browsers
 * that ignore interactive-widget=resizes-content. keyboardInset is the strip
 * covered at the bottom, so a fixed sheet can lift above it.
 */
export function useVisualViewport(): ViewportState {
  const [state, setState] = useState<ViewportState>({ height: 0, keyboardInset: 0 });

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      setState({
        height: vv.height,
        keyboardInset: Math.max(0, window.innerHeight - vv.height - vv.offsetTop),
      });
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return state;
}
