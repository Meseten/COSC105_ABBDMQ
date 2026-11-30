"use client";

import { useEffect } from "react";

// Renders when the React tree itself throws; keeps the failure human-safe and
// sends one bounded report to /api/client-error so the crash reaches the host
// log stream even without an APM SDK.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[coci] global error", error);
    try {
      const payload = JSON.stringify({
        message: error.message,
        digest: error.digest,
        stack: error.stack,
        url: window.location.href,
      });
      if (typeof navigator.sendBeacon === "function") {
        navigator.sendBeacon(
          "/api/client-error",
          new Blob([payload], { type: "application/json" }),
        );
      } else {
        void fetch("/api/client-error", {
          method: "POST",
          body: payload,
          keepalive: true,
          headers: { "Content-Type": "application/json" },
        });
      }
    } catch {
      return;
    }
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          maxWidth: "32rem",
          margin: "5rem auto",
          padding: "0 1.25rem",
          textAlign: "center",
        }}
      >
        <h1 style={{ fontSize: "1.6rem" }}>The kitchen caught fire</h1>
        <p style={{ color: "#666", marginTop: "0.5rem" }}>
          Something went wrong on our end. Your kitchen board is untouched.
        </p>
        <button
          onClick={reset}
          style={{
            marginTop: "1.25rem",
            padding: "0.7rem 1.5rem",
            border: "none",
            borderRadius: 3,
            background: "#4A6B3A",
            color: "#F6F1E5",
            fontSize: "0.95rem",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
