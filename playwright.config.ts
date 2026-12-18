import { readdirSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

/**
 * Reuse the Chrome that Puppeteer already downloaded instead of making
 * Playwright fetch its own browser. Override with PUPPETEER_EXECUTABLE_PATH
 * or CHROME_PATH; falls back to Playwright's bundled chromium if neither
 * the env var nor a Puppeteer cache entry exists.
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

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    launchOptions: executablePath === undefined ? {} : { executablePath },
  },
  webServer: {
    command:
      "bun run build:web && bun run --filter @manimize/web preview -- --host 127.0.0.1 --port 4173",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env["CI"],
    timeout: 120_000,
  },
});
