/** A short tap-back on devices that expose the Vibration API. */
export function haptic(pattern: number | number[] = 10): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Haptics are a nicety; a blocked call should never break the action.
  }
}
