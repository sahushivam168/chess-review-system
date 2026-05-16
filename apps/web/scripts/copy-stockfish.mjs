#!/usr/bin/env node
/**
 * Copy stockfish.js (and any sibling assets it loads) from node_modules
 * into apps/web/public/stockfish/ so the browser can fetch /stockfish/stockfish.js
 * directly as a Worker source.
 *
 * Idempotent: re-running is safe.
 */
import { existsSync, mkdirSync, readdirSync, copyFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const webRoot = join(here, "..");
const publicTarget = join(webRoot, "public", "stockfish");

const candidates = [
  join(webRoot, "node_modules", "stockfish", "src"),
  join(webRoot, "..", "..", "node_modules", "stockfish", "src"),
];

const sourceDir = candidates.find((p) => existsSync(p));
if (!sourceDir) {
  console.warn(
    "[copy-stockfish] stockfish package not found. Run `npm install` first. Skipping.",
  );
  process.exit(0);
}

mkdirSync(publicTarget, { recursive: true });
let copied = 0;
for (const entry of readdirSync(sourceDir)) {
  const src = join(sourceDir, entry);
  if (!statSync(src).isFile()) continue;
  copyFileSync(src, join(publicTarget, entry));
  copied++;
}
console.log(`[copy-stockfish] copied ${copied} file(s) -> ${publicTarget}`);
