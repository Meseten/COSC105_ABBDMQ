/**
 * Reads a recipe page into plain text for the AI extractor.
 *
 * This is server-only. It never trusts the link: only http(s), no credentials
 * or odd ports, every resolved address checked against private ranges, manual
 * redirects checked again, an 8 second budget and a 1.5 MB body ceiling.
 */
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const MAX_BYTES = 1_500_000;
const MAX_TEXT = 12_000;
const MAX_REDIRECTS = 3;

function blockedV4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  if (![a, b].every(Number.isFinite)) return true;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51) ||
    (a === 203 && b === 0) ||
    a >= 224
  );
}

function blockedAddress(ip: string): boolean {
  const v = ip.toLowerCase();
  if (isIP(v) === 4) return blockedV4(v);
  const mapped = v.startsWith("::ffff:") ? v.slice(7) : "";
  if (mapped && isIP(mapped) === 4) return blockedV4(mapped);
  return (
    v === "::" ||
    v === "::1" ||
    v.startsWith("fc") ||
    v.startsWith("fd") ||
    /^fe[89ab]/.test(v) ||
    v.startsWith("ff") ||
    v.startsWith("2001:db8")
  );
}

async function safeUrl(raw: string): Promise<URL> {
  const url = new URL(raw);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("Only http and https recipe links work.");
  }
  if (url.username || url.password) {
    throw new Error("That link has a login in it. Use the plain recipe link.");
  }
  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new Error("That link uses an unusual port, so coci will not open it.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new Error("That link points inside a private network.");
  }
  const addresses = isIP(host)
    ? [{ address: host }]
    : await lookup(host, { all: true, verbatim: true });
  if (addresses.length === 0 || addresses.some((a) => blockedAddress(a.address))) {
    throw new Error("That link points inside a private network.");
  }
  return url;
}

function decodeEntities(text: string): string {
  const named: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " ",
    ndash: "-",
    mdash: "-",
    hellip: "...",
  };
  return text
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n) % 0x10ffff))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) =>
      String.fromCodePoint(parseInt(n, 16) % 0x10ffff),
    )
    .replace(/&([a-z]+);/gi, (all, name: string) => named[name.toLowerCase()] ?? all);
}

/** Removes chrome and tags, leaves readable lines for the model. */
export function htmlToText(html: string): string {
  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<\/(p|div|section|article|li|h[1-6]|tr|br)>/gi, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(cleaned)
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .slice(0, MAX_TEXT);
}

async function readLimited(response: Response): Promise<string> {
  const type = (response.headers.get("content-type") ?? "").toLowerCase();
  if (
    !type.includes("text/html") &&
    !type.includes("application/xhtml") &&
    !type.includes("text/plain")
  ) {
    throw new Error("That link is not a recipe page coci can read.");
  }
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > MAX_BYTES) throw new Error("That page is too large to read.");
  if (!response.body) throw new Error("That page returned no text.");
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      throw new Error("That page is too large to read.");
    }
    chunks.push(value);
  }
  const merged = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    merged.set(chunk, at);
    at += chunk.byteLength;
  }
  return new TextDecoder("utf-8").decode(merged);
}

/** Fetches a public recipe URL and returns up to 12,000 characters of text. */
export async function fetchRecipeText(raw: string): Promise<string> {
  let url = await safeUrl(raw);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(8_000),
      headers: {
        "user-agent": "coci-recipe-importer/1.0 (+https://coci.app)",
        accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
      },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error("That link redirects to nowhere.");
      url = await safeUrl(new URL(location, url).toString());
      continue;
    }
    if (!response.ok) {
      throw new Error(`That recipe page answered ${response.status}.`);
    }
    const text = htmlToText(await readLimited(response));
    if (text.length < 80) {
      throw new Error("That page had too little text. Paste the recipe by hand.");
    }
    return text;
  }
  throw new Error("That link redirects too many times.");
}
