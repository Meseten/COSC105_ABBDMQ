"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff } from "lucide-react";

type Detector = { detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (options?: { formats?: string[] }) => Detector;

/**
 * Barcode entry where the browser supports BarcodeDetector. The caller still
 * decides what the code means; a manual field is always visible as fallback.
 * Kept as a standalone control until a food lookup service is chosen.
 */
export default function BarcodeScanner({
  onCode,
}: {
  onCode: (code: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [scanning, setScanning] = useState(false);
  const [manual, setManual] = useState("");
  const [error, setError] = useState("");

  const supported =
    typeof window !== "undefined" && "BarcodeDetector" in window;

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const stop = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setScanning(false);
  };

  const start = async () => {
    if (!supported) return;
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setScanning(true);
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();

      const Ctor = (window as unknown as { BarcodeDetector: DetectorCtor }).BarcodeDetector;
      const detector = new Ctor({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"] });
      let alive = true;
      const tick = async () => {
        if (!alive || !videoRef.current) return;
        try {
          const found = await detector.detect(videoRef.current);
          const code = found[0]?.rawValue?.trim();
          if (code) {
            onCode(code);
            stop();
            return;
          }
        } catch {
          // a frame can fail while the camera focuses; keep trying
        }
        if (alive) window.setTimeout(tick, 350);
      };
      void tick();
      video.addEventListener("ended", () => {
        alive = false;
      });
    } catch {
      setError("The camera did not open. Type the code below instead.");
      stop();
    }
  };

  return (
    <div className="rounded-xl border border-line bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-bold">Scan a barcode</p>
        <button
          type="button"
          onClick={() => (scanning ? stop() : void start())}
          disabled={!supported}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-paper-deep px-3 text-xs font-bold text-ink-soft active:opacity-70 disabled:opacity-50"
        >
          {scanning ? (
            <CameraOff className="size-3.5" aria-hidden="true" />
          ) : (
            <Camera className="size-3.5" aria-hidden="true" />
          )}
          {scanning ? "Stop" : "Start camera"}
        </button>
      </div>
      <p className="mt-1 text-xs text-mute">
        {supported
          ? "Point the camera at the package. The code is read on this device."
          : "This browser has no BarcodeDetector. Type the digits printed under the barcode."}
      </p>
      {scanning && (
        <video
          ref={videoRef}
          muted
          playsInline
          className="mt-2 aspect-video w-full rounded-lg bg-ink object-cover"
        />
      )}
      {error && <p className="mt-2 text-xs font-bold text-brake">{error}</p>}
      <div className="mt-2 flex gap-2">
        <label className="min-w-0 flex-1 text-xs font-bold">
          <span className="sr-only">Barcode digits</span>
          <input
            type="text"
            inputMode="numeric"
            value={manual}
            maxLength={32}
            onChange={(e) => setManual(e.target.value)}
            placeholder="Barcode digits (fallback)"
            className="h-10 w-full px-3 text-sm font-normal"
          />
        </label>
        <button
          type="button"
          onClick={() => {
            const code = manual.trim();
            if (!code) return;
            onCode(code);
            setManual("");
          }}
          className="min-h-10 rounded-full bg-herb px-4 text-xs font-bold text-paper active:opacity-70"
        >
          Use code
        </button>
      </div>
    </div>
  );
}
