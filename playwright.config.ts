import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

/**
 * Reuse the Chrome that Puppeteer already downloaded instead of making
 * Playwright fetch its own browser. Override with PUPPETEER_EXECUTABLE_PATH
 * or CHROME_PATH; falls back to Playwright's bundled chromium (what CI
 * installs) if neither the env var nor a Puppeteer cache entry exists.
 */
function puppeteerChrome(): string | undefined {
  const fromEnv = process.env["PUPPETEER_EXECUTABLE_PATH"] ?? process.env["CHROME_PATH"];
  if (fromEnv !== undefined && existsSync(fromEnv)) return fromEnv;
  const cache = join(homedir(), ".cache", "puppeteer", "chrome");
  if (!existsSync(cache)) return undefined;
  for (const version of readdirSync(cache).sort().reverse()) {
    const candidate = join(cache, version, "chrome-linux64", "chrome");
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

const executablePath = puppeteerChrome();
// CI builds once in the build job and sets E2E_SKIP_BUILD=1 for e2e.
const skipBuild = process.env["E2E_SKIP_BUILD"] === "1";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  // CI contention flake (export encode + Pyodide wasm compile in
  // parallel workers timed out attempt 1 twice on 2026-12-19, green on
  // rerun both times): one per-test retry in CI only.
  retries: process.env["CI"] ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    launchOptions: {
      ...(executablePath === undefined ? {} : { executablePath }),
      // Headless WebGL2 via SwiftShader is the CI baseline.
      args: ["--use-angle=swiftshader"],
    },
  },
  webServer: {
    command:
      (skipBuild ? "" : "bun run build:web && ") +
      "bun run --filter @manimize/web preview -- --host 127.0.0.1 --port 4173",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env["CI"],
    timeout: 120_000,
  },
});
