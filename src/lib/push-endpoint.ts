/**
 * Browser push endpoints come from the platform push service, never from the
 * cook. Only known services are accepted so a signed-in account cannot point
 * the server's delivery worker at an internal HTTPS host (SSRF).
 */

const ALLOWED_HOSTS = new Set([
  "fcm.googleapis.com",
  "android.googleapis.com",
  "updates.push.services.mozilla.com",
  "push.services.mozilla.com",
  "web.push.apple.com",
]);

const ALLOWED_SUFFIXES = [
  ".notify.windows.com",
  ".push.apple.com",
  ".push.services.mozilla.com",
];

export function isSafePushEndpoint(raw: string): boolean {
  if (!raw || raw.length > 2000) return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== "443") return false;

  const host = url.hostname.toLowerCase();
  return (
    ALLOWED_HOSTS.has(host) ||
    ALLOWED_SUFFIXES.some((suffix) => host.endsWith(suffix))
  );
}