// Renders the service worker from its template with a cache name that changes
// whenever the template or precached assets change (and on every Vercel deploy,
// where the commit SHA is available). Wired into predev, prebuild and postbuild.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const withAssets = process.argv.includes("--with-assets");

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

const assets = withAssets
  ? walk(".next/static")
      .filter((file) => !file.endsWith(".map"))
      .map((file) => `/_next/static/${relative(".next/static", file).split("\\").join("/")}`)
      .sort()
  : [];

const template = readFileSync("scripts/sw.template.js", "utf8");
if (!template.includes("__BUILD_VERSION__") || !template.includes("__BUILD_ASSETS__")) {
  throw new Error("sw.template.js is missing __BUILD_VERSION__ or __BUILD_ASSETS__");
}

const rendered = template.replace("__BUILD_ASSETS__", JSON.stringify(assets));
const local = createHash("sha256").update(rendered).digest("hex").slice(0, 10);
const build = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || local;
const version = build.slice(0, 12);

writeFileSync("public/sw.js", rendered.replaceAll("__BUILD_VERSION__", version));
console.log(
  `sw.js regenerated (cache coci-${version}, ${assets.length} build assets)`,
);
