#!/usr/bin/env node
/**
 * Self-host the pinned Pyodide assets (~12MB) instead of the CDN default:
 *
 *   node packages/sandbox/scripts/copy-pyodide-assets.mjs apps/web/public/pyodide
 *
 * then construct the runner with indexURL `${import.meta.env.BASE_URL}pyodide/`.
 * The loader fetches these files by fixed name from indexURL, which is why
 * hashed bundler asset URLs cannot be used directly.
 */
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ASSETS = [
  "pyodide.mjs",
  "pyodide.asm.js",
  "pyodide.asm.wasm",
  "python_stdlib.zip",
  "pyodide-lock.json",
];

const target = process.argv[2];
if (target === undefined) {
  process.stderr.write("usage: copy-pyodide-assets.mjs <target-dir>\n");
  process.exit(1);
}
const packageDir = dirname(fileURLToPath(import.meta.url));
// Resolve through Node module resolution from this package so hoisted
// (root node_modules) and nested layouts both work.
let sourceDir;
try {
  const require = createRequire(join(packageDir, "..", "package.json"));
  sourceDir = dirname(require.resolve("pyodide/package.json"));
} catch {
  process.stderr.write("pyodide package not found; run bun install first\n");
  process.exit(1);
}
if (!existsSync(sourceDir)) {
  process.stderr.write(`pyodide package not found at ${sourceDir}; run bun install first\n`);
  process.exit(1);
}
const targetDir = resolve(target);
mkdirSync(targetDir, { recursive: true });
for (const asset of ASSETS) {
  copyFileSync(join(sourceDir, asset), join(targetDir, asset));
  process.stdout.write(`copied ${asset}\n`);
}
process.stdout.write(`Pyodide assets self-hosted in ${targetDir}\n`);
