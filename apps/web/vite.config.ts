import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// React 19 for M0/M1 (see docs/DECISIONS.md). The reversible seam for a
// future Redact swap is resolve.alias here + tsconfig paths — app code
// imports only "react" / "react-dom/client", never framework internals.
//
// Workspace packages are aliased to their TypeScript sources so dev/build
// never run against a stale dist/; the packages still emit dist/ for
// Node consumers (scripts/bench.ts, future exporters). Keep these aliases
// in sync with the paths in tsconfig.json.
const pkg = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  // GitHub Pages project site lives under /Manimize/ (VITE_BASE set by
  // .github/workflows/pages.yml); local/desktop builds stay at root.
  base: process.env["VITE_BASE"] ?? "/",
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@manimize\/ir\/frame$/, replacement: pkg("../../packages/ir/src/frame.ts") },
      { find: /^@manimize\/ir$/, replacement: pkg("../../packages/ir/src/index.ts") },
      {
        find: /^@manimize\/renderer\/three$/,
        replacement: pkg("../../packages/renderer/src/three.ts"),
      },
      { find: /^@manimize\/renderer$/, replacement: pkg("../../packages/renderer/src/index.ts") },
      { find: /^@manimize\/templates$/, replacement: pkg("../../packages/templates/src/index.ts") },
      {
        find: /^@manimize\/templates\/concepts$/,
        replacement: pkg("../../packages/templates/src/concepts/index.ts"),
      },
      { find: /^@manimize\/llm$/, replacement: pkg("../../packages/llm/src/index.ts") },
      {
        find: /^@manimize\/manim-shim$/,
        replacement: pkg("../../packages/manim-shim/src/index.ts"),
      },
      {
        find: /^@manimize\/sandbox\/worker$/,
        replacement: pkg("../../packages/sandbox/src/pyodide-worker.ts"),
      },
      { find: /^@manimize\/sandbox$/, replacement: pkg("../../packages/sandbox/src/index.ts") },
    ],
  },
  server: { port: 5173 },
  preview: { port: 4173 },
  build: {
    // CI contract: production build lands in repo-root dist/ (artifact +
    // bundle-size report in .github/workflows/ci.yml).
    outDir: "../../dist",
    emptyOutDir: true,
  },
});
