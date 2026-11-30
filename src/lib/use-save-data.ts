"use client";

import { useEffect, useState } from "react";

type ConnectionLike = {
  saveData?: boolean;
  addEventListener?: (type: "change", listener: () => void) => void;
  removeEventListener?: (type: "change", listener: () => void) => void;
};

/**
 * Save-Data arrives as a request header on the first document (the layout
 * mirrors it to data-save-data), while navigator.connection.saveData covers
 * later client navigation and browsers that do not send the header.
 */
export function useSaveData(): boolean {
  const [saveData, setSaveData] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    const connection = (navigator as Navigator & { connection?: ConnectionLike })
      .connection;
    const reduced = window.matchMedia("(prefers-reduced-data: reduce)");
    const update = () => {
      setSaveData(
        root.dataset.saveData === "1" ||
          connection?.saveData === true ||
          reduced.matches,
      );
    };
    update();
    connection?.addEventListener?.("change", update);
    reduced.addEventListener?.("change", update);
    return () => {
      connection?.removeEventListener?.("change", update);
      reduced.removeEventListener?.("change", update);
    };
  }, []);

  return saveData;
}
