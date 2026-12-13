/**
 * Reads a recipe page into plain text for the AI extractor.
 *
 * This is server-only. The link is never trusted: only http(s), no credentials
 * or odd ports, every resolved address checked against private ranges, and the
 * socket pinned to the checked address so a second DNS answer cannot redirect
 * the fetch inward. Redirects repeat every check, with an 8 second budget and
 * a 1.5 MB body ceiling.
 */
import { lookup } from "node:dns/promises";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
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

export function isBlockedAddress(ip: string): boolean {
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

type Target = { url: URL; address: string };

async function safeUrl(raw: string): Promise<Target> {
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
  if (addresses.length === 0 || addresses.some((a) => isBlockedAddress(a.address))) {
    throw new Error("That link points inside a private network.");
  }
  return { url, address: addresses[0].address };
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

/** Only text pages are read; images, PDFs and binaries are refused. */
export function isReadableType(type: string): boolean {
  return (
    type.includes("text/html") ||
    type.includes("application/xhtml") ||
    type.includes("text/plain")
  );
}

/** A declared body larger than the ceiling is refused before download. */
export function exceedsLimit(declared: number): boolean {
  return Number.isFinite(declared) && declared > MAX_BYTES;
}

type Page = {
  status: number;
  location: string | null;
  type: string;
  body: string;
};

/** One GET to the pinned address, with the real host kept in Host and SNI. */
function requestPage(url: URL, address: string): Promise<Page> {
  return new Promise((resolve, reject) => {
    const secure = url.protocol === "https:";
    const options = {
      hostname: address,
      family: isIP(address) === 6 ? 6 : 4,
      port: url.port || (secure ? 443 : 80),
      path: `${url.pathname}${url.search}`,
      method: "GET",
      headers: {
        host: url.hostname,
        "user-agent": "coci-recipe-importer/1.0 (+https://coci.app)",
        accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
      },
      timeout: 8_000,
      ...(secure ? { servername: url.hostname } : {}),
    };
    const req = (secure ? httpsRequest : httpRequest)(options, (res) => {
      const status = res.statusCode ?? 0;
      const type = String(res.headers["content-type"] ?? "").toLowerCase();
      const location = res.headers.location ? String(res.headers.location) : null;
      if (status >= 300 && status < 400) {
        res.resume();
        resolve({ status, location, type, body: "" });
        return;
      }
      const declared = Number(res.headers["content-length"] ?? 0);
      if (exceedsLimit(declared)) {
        res.resume();
        reject(new Error("That page is too large to read."));
        return;
      }
      if (!isReadableType(type)) {
        res.resume();
        reject(new Error("That link is not a recipe page coci can read."));
        return;
      }
      const chunks: Buffer[] = [];
      let total = 0;
      res.on("data", (chunk: Buffer) => {
        total += chunk.length;
        if (total > MAX_BYTES) {
          req.destroy(new Error("That page is too large to read."));
          return;
        }
        chunks.push(chunk);
      });
      res.on("end", () => {
        if (status < 200 || status >= 300) {
          reject(new Error(`That recipe page answered ${status}.`));
          return;
        }
        resolve({
          status,
          location,
          type,
          body: Buffer.concat(chunks).toString("utf8"),
        });
      });
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error("That recipe page took too long.")));
    req.on("error", reject);
    req.end();
  });
}

/** Fetches a public recipe URL and returns up to 12,000 characters of text. */
export async function fetchRecipeText(raw: string): Promise<string> {
  let target = await safeUrl(raw);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const page = await requestPage(target.url, target.address);
    if (page.status >= 300 && page.status < 400) {
      if (!page.location) throw new Error("That link redirects to nowhere.");
      target = await safeUrl(new URL(page.location, target.url).toString());
      continue;
    }
    const text = htmlToText(page.body);
    if (text.length < 80) {
      throw new Error("That page had too little text. Paste the recipe by hand.");
    }
    return text;
  }
  throw new Error("That link redirects too many times.");
}
