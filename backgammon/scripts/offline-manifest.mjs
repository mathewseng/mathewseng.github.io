import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, relative } from "node:path";
const base = new URL("..", import.meta.url).pathname;
// Shared files the Backgammon pages load; hashed into the release and precached.
// Keep in sync with tests/deployment.test.mjs and tests/manifest-generator.test.mjs.
// Fonts stay out of this list (and so out of BG_SHELL).
const SHARED_FILES = ["tokens.css", "app.css", "hub.css", "hub-art.css", "hub.js", "peer-room.js", "vendor/peerjs-1.5.2.min.js", "icons.svg", "tabs.js", "sheet.js", "card-drag.js", "keycap.js"];
// The recovery page is outside the offline cache and links nothing, so its
// token values are copied from shared/tokens.css here (refresh-tokens.mjs).
const refreshPage = join(base, "refresh", "index.html");
if (existsSync(refreshPage)) {
  const { writeRefreshTokens } = await import("./refresh-tokens.mjs");
  const page = readFileSync(refreshPage, "utf8"),
    next = writeRefreshTokens(page, readFileSync(join(base, "..", "shared", "tokens.css"), "utf8"));
  if (next !== page) writeFileSync(refreshPage, next);
}
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => !e.name.startsWith("."))
    .flatMap((e) =>
      e.isDirectory()
        ? ((dir === join(base, "vision") || dir.startsWith(join(base, "vision") + "/")) && ["audit", "media"].includes(e.name)) || [
            "tests",
            "test-results",
            "scripts",
            "docs",
            "source",
            "node_modules",
            "refresh",
          ].includes(e.name)
          ? []
          : walk(join(dir, e.name))
        : [join(dir, e.name)],
    );
}
const files = walk(base).filter(
  (p) =>
    !p.endsWith(".md") &&
    !p.endsWith("offline-manifest.js") &&
    !p.endsWith("sw.js") &&
    !p.endsWith("package.json"),
);
const heavy = files.filter((p) => p.includes("/engine/vendor/")),
  book = files.filter((p) => p.includes("/engine/opening-book-data/")),
  shell = files.filter((p) => !heavy.includes(p) && !book.includes(p));
const hash = createHash("sha256");
hash.update("backgammon-offline-v2\0");
// Some browsers retain decoded stylesheets across service-worker upgrades.
// Give each HTML entry's local scripts/styles a new URL on every release.
const assetReference =
  /\b(src|href)="(?![a-z]+:|\/\/)([^"?#]+\.(?:css|m?js))(?:\?bgv=[a-z0-9]+)?"/g;
const htmlVersion = (text, version = "") =>
  text.replace(
    assetReference,
    (_, attr, path) => `${attr}="${path}${version ? `?bgv=${version}` : ""}"`,
  );
const workerPath = join(base, "sw.js");
const worker = readFileSync(workerPath, "utf8");
// Normalize the generated revision before hashing to avoid a circular hash.
// Updating the main worker bytes also fixes older registrations whose imported
// scripts can otherwise remain in Safari's HTTP cache until a later check.
const importLine = /importScripts\("\.\/offline-manifest\.js\?v=[a-z0-9]+"\);/;
if (!importLine.test(worker))
  throw new Error("Missing generated manifest import in sw.js");
hash.update(
  worker.replace(
    importLine,
    'importScripts("./offline-manifest.js?v=generated");',
  ),
);
for (const p of files.sort()) {
  const source = readFileSync(p);
  hash
    .update(relative(base, p))
    .update(p.endsWith(".html") ? htmlVersion(source.toString()) : source);
}
for (const shared of SHARED_FILES) {
  hash.update(shared).update(readFileSync(join(base, "..", "shared", shared)));
}
const url = (p) => "/backgammon/" + relative(base, p);
const sharedUrls = SHARED_FILES.map((name) => "/shared/" + name);
const engineDigests = Object.fromEntries(
  heavy.map((p) => [
    url(p),
    createHash("sha256").update(readFileSync(p)).digest("hex"),
  ]),
);
const bookDigests = Object.fromEntries(book.map((p) => [url(p),
  createHash("sha256").update(readFileSync(p)).digest("hex")]));
// The first move and the opening guide must work on a fresh offline install.
const offlineBookPaths = new Set([
  "/backgammon/engine/opening-book-data/xg/index.json",
  "/backgammon/engine/opening-book-data/doubles/index.json",
]);
const installedBook = book.map(url).filter((path) => offlineBookPaths.has(path));
// A change to which assets install offline is itself a new worker release.
hash.update("\0installed-book\0" + installedBook.join("\0"));
const version = hash.digest("hex").slice(0, 16);
for (const file of shell.filter((path) => path.endsWith(".html")))
  writeFileSync(file, htmlVersion(readFileSync(file, "utf8"), version));
// Per-file digests let an update reuse unchanged files an earlier release saved.
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const shellDigests = Object.fromEntries([
  ...shell.map((p) => [url(p), sha(readFileSync(p))]),
  ...SHARED_FILES.map((name) => ["/shared/" + name, sha(readFileSync(join(base, "..", "shared", name)))]),
]);
writeFileSync(
  workerPath,
  worker.replace(
    importLine,
    `importScripts("./offline-manifest.js?v=${version}");`,
  ),
);
writeFileSync(
  join(base, "offline-manifest.js"),
  `// Generated by scripts/offline-manifest.mjs\nself.BG_CACHE_VERSION='${version}';\nself.BG_SHELL=${JSON.stringify([...shell.map(url), ...sharedUrls, ...installedBook])};\nself.BG_SHELL_DIGESTS=${JSON.stringify(shellDigests)};\nself.BG_ENGINE=${JSON.stringify(heavy.map(url))};\nself.BG_ENGINE_DIGESTS=${JSON.stringify(engineDigests)};\nself.BG_BOOK_DIGESTS=${JSON.stringify(bookDigests)};\n`,
);
