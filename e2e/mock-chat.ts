/**
 * Shared chat e2e plumbing: spawn the deterministic mock LLM on a
 * per-worker port (no playwright.config change needed) and drive /chat
 * in mock mode (?mock=1&mockBase=..., docs/M2-CONTRACT.md testids).
 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync } from "node:fs";
import { expect, type Page } from "@playwright/test";

export interface MockHandle {
  readonly port: number;
  stop(): void;
}

async function waitForHealth(port: number, child: ChildProcess): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (child.exitCode !== null) throw new Error(`mock-llm exited early (${child.exitCode})`);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/healthz`);
      if (response.ok) return;
    } catch {
      // Not up yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`mock-llm did not start on port ${port}`);
}

export async function startMock(port: number): Promise<MockHandle> {
  const child = spawn("bun", ["scripts/mock-llm.ts"], {
    env: { ...process.env, MOCK_PORT: String(port) },
    stdio: "ignore",
  });
  await waitForHealth(port, child);
  return {
    port,
    stop: () => {
      child.kill("SIGTERM");
    },
  };
}

export async function openChat(page: Page, port: number): Promise<void> {
  await page.goto(`/chat?mock=1&mockBase=http://127.0.0.1:${port}/v1`);
  await expect(page.getByTestId("chat-page")).toBeVisible();
}

export async function sendPrompt(page: Page, prompt: string, tap = false): Promise<void> {
  await page.getByTestId("chat-input").fill(prompt);
  if (tap) await page.getByTestId("chat-send").tap();
  else await page.getByTestId("chat-send").click();
}

export async function expectScene(page: Page, title: RegExp): Promise<void> {
  await expect(page.getByTestId("scene-title")).toHaveText(title, { timeout: 20_000 });
  await expect(page.getByTestId("scene-stage")).toBeVisible();
}

/**
 * Inspector/settings may sit behind a tab (mobile bottom nav) or a
 * disclosure (desktop). Reveal by tab name when not already visible.
 */
export async function reveal(page: Page, testId: string, tabName: RegExp): Promise<void> {
  const target = page.getByTestId(testId);
  if (await target.isVisible().catch(() => false)) return;
  // Prefer the bottom-nav tab by testid: name regexes also match e.g.
  // "+ New chat" in the offscreen conversation drawer.
  const navTab = page.getByTestId(`nav-${tabName.source.toLowerCase()}`);
  const tab =
    (await navTab.count()) > 0 ? navTab : page.getByRole("button", { name: tabName }).first();
  if (await tab.isVisible().catch(() => false)) await tab.click();
  await expect(target).toBeVisible({ timeout: 10_000 });
}

export async function screenshot(page: Page, name: "desktop" | "phone"): Promise<void> {
  mkdirSync("test-results/m2-screenshots", { recursive: true });
  await page.screenshot({ path: `test-results/m2-screenshots/${name}.png`, fullPage: true });
}
