// Renders the service worker from its template with a cache name that changes
// whenever the template changes (and on every Vercel deploy, where the commit
// SHA is available). Wired into predev and prebuild.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const template = readFileSync("scripts/sw.template.js", "utf8");
if (!template.includes("__BUILD_VERSION__")) {
  throw new Error("sw.template.js is missing __BUILD_VERSION__");
}

const local = createHash("sha256").update(template).digest("hex").slice(0, 10);
const build =
  process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || local;
const version = build.slice(0, 12);

writeFileSync("public/sw.js", template.replaceAll("__BUILD_VERSION__", version));
console.log(`sw.js regenerated (cache coci-${version})`);
